import fs from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { parseMarkdown } from './md-to-html.js';
import {
  CHROME_CANDIDATES_BASIC,
  CdpConnection,
  copyHtmlToClipboard,
  copyImageToClipboard,
  findExistingChromeDebugPort,
  getDefaultProfileDir,
  pasteFromClipboard,
  launchChrome,
  openPageSession,
  sleep,
  waitForChromeDebugPort,
} from './x-utils.js';

const X_ARTICLES_URL = 'https://x.com/compose/articles';

const I18N_SELECTORS = {
  titleInput: [
    'textarea[placeholder="Add a title"]',
    'textarea[placeholder="添加标题"]',
    'textarea[placeholder="タイトルを追加"]',
    'textarea[placeholder="제목 추가"]',
    'textarea[name="Article Title"]',
  ],
  addPhotosButton: [
    '[aria-label="Add photos or video"]',
    '[aria-label="添加照片或视频"]',
    '[aria-label="写真や動画を追加"]',
    '[aria-label="사진 또는 동영상 추가"]',
  ],
  previewButton: [
    'a[href*="/preview"]',
    '[data-testid="previewButton"]',
    'button[aria-label*="preview" i]',
    'button[aria-label*="预览" i]',
    'button[aria-label*="プレビュー" i]',
    'button[aria-label*="미리보기" i]',
  ],
  publishButton: [
    '[data-testid="publishButton"]',
    'button[aria-label*="publish" i]',
    'button[aria-label*="发布" i]',
    'button[aria-label*="公開" i]',
    'button[aria-label*="게시" i]',
  ],
};

interface ArticleOptions {
  markdownPath: string;
  coverImage?: string;
  title?: string;
  submit?: boolean;
  profileDir?: string;
  chromePath?: string;
  connectOnly?: boolean;
  cdpUrl?: string;
  screenshotPath?: string;
}

async function resolveCdpWebSocketUrl(cdpUrl: string): Promise<string> {
  const trimmed = cdpUrl.trim();
  if (trimmed.startsWith('ws://') || trimmed.startsWith('wss://')) {
    return trimmed;
  }

  const baseUrl = trimmed.replace(/\/$/, '');
  const versionUrl = baseUrl.endsWith('/json/version') ? baseUrl : `${baseUrl}/json/version`;
  const response = await fetch(versionUrl, { signal: AbortSignal.timeout(10_000) });
  if (!response.ok) {
    throw new Error(`CDP endpoint not ready: ${response.status} ${response.statusText}`);
  }
  const payload = await response.json() as { webSocketDebuggerUrl?: string };
  if (!payload.webSocketDebuggerUrl) {
    throw new Error('CDP endpoint did not return webSocketDebuggerUrl');
  }
  return payload.webSocketDebuggerUrl;
}

export async function publishArticle(options: ArticleOptions): Promise<void> {
  const { markdownPath, submit = false, profileDir = getDefaultProfileDir() } = options;

  console.log('[x-article] Parsing markdown...');
  const parsed = await parseMarkdown(markdownPath, {
    title: options.title,
    coverImage: options.coverImage,
  });

  console.log(`[x-article] Title: ${parsed.title}`);
  console.log(`[x-article] Cover: ${parsed.coverImage ?? 'none'}`);
  console.log(`[x-article] Content images: ${parsed.contentImages.length}`);

  // Save HTML to temp file
  const htmlPath = path.join(os.tmpdir(), 'x-article-content.html');
  await writeFile(htmlPath, parsed.html, 'utf-8');
  console.log(`[x-article] HTML saved to: ${htmlPath}`);

  await mkdir(profileDir, { recursive: true });

  let cdp: CdpConnection | null = null;
  let reusing = false;

  try {
    // Step 1: Try to connect to an explicitly supplied CDP endpoint, then
    // fall back to the profile's already-running debug session.
    let wsUrl: string | null = null;
    if (options.cdpUrl) {
      wsUrl = await resolveCdpWebSocketUrl(options.cdpUrl);
      console.log('[x-article] Using explicit CDP endpoint:', options.cdpUrl);
      reusing = true;
    } else {
      try {
        const activePortPath = path.join(profileDir, 'DevToolsActivePort');
        const activePortContent = await fs.promises.readFile(activePortPath, 'utf-8');
        const lines = activePortContent.trim().split(/\r?\n/);
        if (lines[0] && lines[1]) {
          wsUrl = `ws://127.0.0.1:${lines[0]}${lines[1]}`;
          console.log('[x-article] Found running Chrome DevToolsActivePort, wsUrl:', wsUrl);
          reusing = true;
        }
      } catch {
        // DevToolsActivePort not found
      }
    }

    // Step 2: If no running Chrome found, try findExistingChromeDebugPort, then launch new.
    // Never kill existing Chrome: this tool is allowed to fill drafts, not manage the
    // user's daily browser lifecycle.
    if (!wsUrl) {
      const existingPort = await findExistingChromeDebugPort(profileDir);
      if (existingPort !== null) {
        console.log(`[x-article] Found existing Chrome debug port: ${existingPort}`);
        wsUrl = await waitForChromeDebugPort(existingPort, 30_000, { includeLastError: true });
        reusing = true;
      } else {
        if (options.connectOnly) {
          throw new Error(
            'No running Chrome debug session found. Open Chrome, enable remote debugging, then rerun with --connect-only.',
          );
        }
        console.log('[x-article] No debug port available. Launching Chrome without touching existing browser processes...');
        const launched = await launchChrome(X_ARTICLES_URL, profileDir, CHROME_CANDIDATES_BASIC, options.chromePath);
        wsUrl = await waitForChromeDebugPort(launched.port, 30_000, { includeLastError: true });
        reusing = false;
      }
    }

    try {
      cdp = await CdpConnection.connect(wsUrl, 30_000, { defaultTimeoutMs: 60_000 });
    } catch (error) {
      throw new Error(
        [
          `Cannot connect to Chrome CDP endpoint: ${wsUrl}`,
          'If Chrome was enabled through chrome://inspect/#remote-debugging, toggle remote debugging off/on or restart Chrome and enable it again.',
          'A stale DevToolsActivePort file can leave port 9222 listening while the browser WebSocket no longer responds.',
          `Original error: ${error instanceof Error ? error.message : String(error)}`,
        ].join('\n'),
      );
    }

    // Step 3: Find the correct browser context (the one with X login)
    const targetsRes = await cdp.send<{ targetInfos: any[] }>('Target.getTargets', {});

    const isXUrl = (url: string): boolean => {
      try {
        const hostname = new URL(url).hostname;
        return hostname === 'x.com' || hostname === 'twitter.com' || hostname.endsWith('.x.com') || hostname.endsWith('.twitter.com');
      } catch { return false; }
    };

    const xPageTab = targetsRes.targetInfos.find(t =>
      t.type === 'page' && isXUrl(t.url) && !t.url.includes('/compose/articles') && !t.title.includes('Page not found')
    );
    const targetContextId = xPageTab?.browserContextId;
    if (targetContextId) {
      console.log(`[x-article] Using browser context: ${targetContextId} (from tab: ${xPageTab.title})`);
    } else {
      // Fallback: use default browser context
      const ctxRes = await cdp.send<{ defaultBrowserContextId: string }>('Target.getBrowserContexts', {});
      console.log(`[x-article] No X tab found, using default context: ${ctxRes.defaultBrowserContextId}`);
    }

    // Step 4: Close ALL existing articles/compose tabs to start fresh
    for (const t of targetsRes.targetInfos) {
      if (t.type === 'page' && isXUrl(t.url) && t.url.includes('/compose/articles')) {
        console.log(`[x-article] Closing stale tab: ${t.title}`);
        try { await cdp.send('Target.closeTarget', { targetId: t.targetId }); } catch(e) {}
      }
    }
    await sleep(500);

    // Step 5: Create a fresh articles tab in the correct context
    // Determine context to use
    let createContextId = targetContextId;
    if (!createContextId) {
      const ctxRes = await cdp.send<{ defaultBrowserContextId: string }>('Target.getBrowserContexts', {});
      createContextId = ctxRes.defaultBrowserContextId;
    }
    console.log(`[x-article] Creating new articles tab in context: ${createContextId}...`);
    const createdTarget = await cdp.send<{ targetId: string }>('Target.createTarget', {
      url: X_ARTICLES_URL,
      browserContextId: createContextId,
    });
    await cdp.send('Target.activateTarget', { targetId: createdTarget.targetId });
    await sleep(2000);

    const page = await openPageSession({
      cdp,
      reusing: true, // Always true since we created the target above
      url: X_ARTICLES_URL,
      matchTarget: (target) => target.type === 'page' && target.url.startsWith(X_ARTICLES_URL) && target.browserContextId === createContextId,
      enablePage: true,
      enableRuntime: true,
      enableDom: true,
    });
    const { sessionId } = page;
    await cdp.send('Target.activateTarget', { targetId: page.targetId });
    await cdp.send('Page.bringToFront', {}, { sessionId });
    try {
      const windowInfo = await cdp.send<{ windowId: number }>('Browser.getWindowForTarget', {
        targetId: page.targetId,
      });
      await cdp.send('Browser.setWindowBounds', {
        windowId: windowInfo.windowId,
        bounds: { windowState: 'maximized' },
      });
      await sleep(800);
    } catch (error) {
      console.warn('[x-article] Could not maximize Chrome window:', error instanceof Error ? error.message : error);
    }

    console.log('[x-article] Waiting for articles page...');
    await sleep(1000);

    // Wait for and click "create" button
    const waitForElement = async (selector: string, timeoutMs = 60_000): Promise<boolean> => {
      const start = Date.now();
      while (Date.now() - start < timeoutMs) {
        const result = await cdp!.send<{ result: { value: boolean } }>('Runtime.evaluate', {
          expression: `!!document.querySelector('${selector}')`,
          returnByValue: true,
        }, { sessionId });
        if (result.result.value) return true;
        await sleep(500);
      }
      return false;
    };

    const clickElement = async (selector: string): Promise<boolean> => {
      const result = await cdp!.send<{ result: { value: boolean } }>('Runtime.evaluate', {
        expression: `(() => { const el = document.querySelector('${selector}'); if (el) { el.click(); return true; } return false; })()`,
        returnByValue: true,
      }, { sessionId });
      return result.result.value;
    };

    const typeText = async (selector: string, text: string): Promise<void> => {
      await cdp!.send('Runtime.evaluate', {
        expression: `(() => {
          const el = document.querySelector('${selector}');
          if (el) {
            el.focus();
            document.execCommand('insertText', false, ${JSON.stringify(text)});
          }
        })()`,
      }, { sessionId });
    };

    const pressKey = async (key: string, modifiers = 0): Promise<void> => {
      await cdp!.send('Input.dispatchKeyEvent', {
        type: 'keyDown',
        key,
        code: `Key${key.toUpperCase()}`,
        modifiers,
        windowsVirtualKeyCode: key.toUpperCase().charCodeAt(0),
      }, { sessionId });
      await cdp!.send('Input.dispatchKeyEvent', {
        type: 'keyUp',
        key,
        code: `Key${key.toUpperCase()}`,
        modifiers,
        windowsVirtualKeyCode: key.toUpperCase().charCodeAt(0),
      }, { sessionId });
    };

    // Check if we're on the articles list page (has Write button)
    console.log('[x-article] Looking for Write button...');
    const writeButtonFound = await waitForElement('[data-testid="empty_state_button_text"]', 10_000);

    if (writeButtonFound) {
      console.log('[x-article] Clicking Write button...');
      await cdp.send('Runtime.evaluate', {
        expression: `document.querySelector('[data-testid="empty_state_button_text"]')?.click()`,
      }, { sessionId });
      await sleep(2000);
    } else {
      console.log('[x-article] Looking for create button...');
      const createButtonFound = await waitForElement('button[aria-label="create"], [role="button"][aria-label="create"]', 10_000);
      if (createButtonFound) {
        console.log('[x-article] Clicking create button...');
        await cdp.send('Runtime.evaluate', {
          expression: `document.querySelector('button[aria-label="create"], [role="button"][aria-label="create"]')?.click()`,
        }, { sessionId });
        await sleep(2000);
      }
    }

    // Wait for editor (title textarea)
    const titleSelectors = I18N_SELECTORS.titleInput.join(', ');
    console.log('[x-article] Waiting for editor...');
    const editorFound = await waitForElement(titleSelectors, 30_000);
    if (!editorFound) {
      console.log('[x-article] Editor not found. Please ensure you have X Premium and are logged in.');
      await sleep(60_000);
      throw new Error('Editor not found');
    }

    // Upload cover image
    if (parsed.coverImage) {
      console.log('[x-article] Uploading cover image...');

      // Click "Add photos or video" button
      const addPhotosSelectors = JSON.stringify(I18N_SELECTORS.addPhotosButton);
      await cdp.send('Runtime.evaluate', {
        expression: `(() => {
          const selectors = ${addPhotosSelectors};
          for (const sel of selectors) {
            const el = document.querySelector(sel);
            if (el) { el.click(); return true; }
          }
          return false;
        })()`,
      }, { sessionId });
      await sleep(1500);

      // Use file input directly
      const { root } = await cdp.send<{ root: { nodeId: number } }>('DOM.getDocument', {}, { sessionId });
      const { nodeId } = await cdp.send<{ nodeId: number }>('DOM.querySelector', {
        nodeId: root.nodeId,
        selector: '[data-testid="fileInput"], input[type="file"][accept*="image"]',
      }, { sessionId });

      if (nodeId) {
        await cdp.send('DOM.setFileInputFiles', {
          nodeId,
          files: [parsed.coverImage],
        }, { sessionId });
        console.log('[x-article] Cover image file set');

        // Wait for Apply button to appear and click it. X currently renders the
        // cropper action as plain button text in some locales/builds.
        console.log('[x-article] Waiting for Apply button...');
        const waitForApplyButton = async (timeoutMs = 45_000): Promise<boolean> => {
          const start = Date.now();
          while (Date.now() - start < timeoutMs) {
            const result = await cdp!.send<{ result: { value: boolean } }>('Runtime.evaluate', {
              expression: `(() => {
                const buttons = [...document.querySelectorAll('button,[role="button"]')];
                return buttons.some((el) =>
                  el.getAttribute('data-testid') === 'applyButton' ||
                  /^Apply$/i.test((el.innerText || el.textContent || '').trim()) ||
                  /apply/i.test(el.getAttribute('aria-label') || '')
                );
              })()`,
              returnByValue: true,
            }, { sessionId });
            if (result.result.value) return true;
            await sleep(500);
          }
          return false;
        };

        const clickApplyButton = async (): Promise<boolean> => {
          const result = await cdp!.send<{ result: { value: boolean } }>('Runtime.evaluate', {
            expression: `(() => {
              const buttons = [...document.querySelectorAll('button,[role="button"]')];
              const button = buttons.find((el) =>
                el.getAttribute('data-testid') === 'applyButton' ||
                /^Apply$/i.test((el.innerText || el.textContent || '').trim()) ||
                /apply/i.test(el.getAttribute('aria-label') || '')
              );
              if (!button) return false;
              button.click();
              return true;
            })()`,
            returnByValue: true,
          }, { sessionId });
          return result.result.value;
        };

        const applyFound = await waitForApplyButton(45_000);
        if (applyFound) {
          // Check if modal is present
          const isModalOpen = async (): Promise<boolean> => {
            const result = await cdp!.send<{ result: { value: boolean } }>('Runtime.evaluate', {
              expression: `!!document.querySelector('[role="dialog"][aria-modal="true"]')`,
              returnByValue: true,
            }, { sessionId });
            return result.result.value;
          };

          // Click Apply button with retry logic
          const maxRetries = 3;
          for (let attempt = 1; attempt <= maxRetries; attempt++) {
            console.log(`[x-article] Clicking Apply button (attempt ${attempt}/${maxRetries})...`);

            await clickApplyButton();

            // Wait for modal to close (up to 5 seconds per attempt)
            const closeTimeout = 5000;
            const checkInterval = 300;
            const startTime = Date.now();
            let modalClosed = false;

            while (Date.now() - startTime < closeTimeout) {
              await sleep(checkInterval);
              const stillOpen = await isModalOpen();
              if (!stillOpen) {
                modalClosed = true;
                break;
              }
            }

            if (modalClosed) {
              console.log('[x-article] Cover image applied, modal closed');
              await sleep(500);
              break;
            }

            if (attempt < maxRetries) {
              console.log('[x-article] Modal still open, retrying...');
            } else {
              console.log('[x-article] Modal did not close after all attempts, continuing anyway...');
            }
          }
        } else {
          console.log('[x-article] Apply button not found, continuing...');
        }
      }
    }

    // Fill title using keyboard input
    if (parsed.title) {
      console.log('[x-article] Filling title...');

      // Focus title input
      const titleInputSelectors = JSON.stringify(I18N_SELECTORS.titleInput);
      await cdp.send('Runtime.evaluate', {
        expression: `(() => {
          const selectors = ${titleInputSelectors};
          for (const sel of selectors) {
            const el = document.querySelector(sel);
            if (el) { el.focus(); return true; }
          }
          return false;
        })()`,
      }, { sessionId });
      await sleep(200);

      // Type title character by character using insertText
      await cdp.send('Input.insertText', { text: parsed.title }, { sessionId });
      await sleep(300);

      // Tab out to trigger save
      await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 }, { sessionId });
      await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 }, { sessionId });
      await sleep(500);
    }

    // Insert HTML content
    console.log('[x-article] Inserting content...');

    // Read HTML content
    const htmlContent = fs.readFileSync(htmlPath, 'utf-8');

    // Focus on DraftEditor body
    await cdp.send('Runtime.evaluate', {
      expression: `(() => {
        const editor = document.querySelector('.DraftEditor-editorContainer [contenteditable="true"]');
        if (editor) {
          editor.focus();
          editor.click();
          return true;
        }
        return false;
      })()`,
    }, { sessionId });
    await sleep(300);

    // Method 1: Simulate paste event with HTML data
    console.log('[x-article] Attempting to insert HTML via paste event...');
    const pasteResult = await cdp.send<{ result: { value: boolean } }>('Runtime.evaluate', {
      expression: `(() => {
        const editor = document.querySelector('.DraftEditor-editorContainer [contenteditable="true"]');
        if (!editor) return false;

        const html = ${JSON.stringify(htmlContent)};

        // Create a paste event with HTML data
        const dt = new DataTransfer();
        dt.setData('text/html', html);
        dt.setData('text/plain', html.replace(/<[^>]*>/g, ''));

        const pasteEvent = new ClipboardEvent('paste', {
          bubbles: true,
          cancelable: true,
          clipboardData: dt
        });

        editor.dispatchEvent(pasteEvent);
        return true;
      })()`,
      returnByValue: true,
    }, { sessionId });

    await sleep(1000);

    // Check if content was inserted
    const contentCheck = await cdp.send<{ result: { value: number } }>('Runtime.evaluate', {
      expression: `document.querySelector('.DraftEditor-editorContainer [data-contents="true"]')?.innerText?.length || 0`,
      returnByValue: true,
    }, { sessionId });

    if (contentCheck.result.value > 50) {
      console.log(`[x-article] Content inserted successfully (${contentCheck.result.value} chars)`);
    } else {
      console.log('[x-article] Paste event may not have worked, trying insertHTML...');

      // Method 2: Use execCommand insertHTML
      await cdp.send('Runtime.evaluate', {
        expression: `(() => {
          const editor = document.querySelector('.DraftEditor-editorContainer [contenteditable="true"]');
          if (!editor) return false;
          editor.focus();
          document.execCommand('insertHTML', false, ${JSON.stringify(htmlContent)});
          return true;
        })()`,
      }, { sessionId });

      await sleep(1000);

      // Check again
      const check2 = await cdp.send<{ result: { value: number } }>('Runtime.evaluate', {
        expression: `document.querySelector('.DraftEditor-editorContainer [data-contents="true"]')?.innerText?.length || 0`,
        returnByValue: true,
      }, { sessionId });

      if (check2.result.value > 50) {
        console.log(`[x-article] Content inserted via execCommand (${check2.result.value} chars)`);
      } else {
        console.log('[x-article] Auto-insert failed. HTML copied to clipboard - please paste manually (Cmd+V)');
        copyHtmlToClipboard(htmlPath);
        // Wait for manual paste
        console.log('[x-article] Waiting 30s for manual paste...');
        await sleep(30_000);
      }
    }

    // Insert content images (reverse order to maintain positions)
    if (parsed.contentImages.length > 0) {
      console.log('[x-article] Inserting content images...');

      // First, check what placeholders exist in the editor
      const editorContent = await cdp.send<{ result: { value: string } }>('Runtime.evaluate', {
        expression: `document.querySelector('.DraftEditor-editorContainer [data-contents="true"]')?.innerText || ''`,
        returnByValue: true,
      }, { sessionId });

      console.log('[x-article] Checking for placeholders in content...');
      for (const img of parsed.contentImages) {
        // Use regex for exact match (not followed by digit, e.g., XIMGPH_1 should not match XIMGPH_10)
        const regex = new RegExp(img.placeholder + '(?!\\d)');
        if (regex.test(editorContent.result.value)) {
          console.log(`[x-article] Found: ${img.placeholder}`);
        } else {
          console.log(`[x-article] NOT found: ${img.placeholder}`);
        }
      }

      // Process images in XIMGPH order (1, 2, 3, ...) regardless of blockIndex
      const getPlaceholderIndex = (placeholder: string): number => {
        const match = placeholder.match(/XIMGPH_(\d+)/);
        return match ? Number(match[1]) : Number.POSITIVE_INFINITY;
      };
      const sortedImages = [...parsed.contentImages].sort(
        (a, b) => getPlaceholderIndex(a.placeholder) - getPlaceholderIndex(b.placeholder),
      );

      for (let i = 0; i < sortedImages.length; i++) {
        const img = sortedImages[i]!;
        console.log(`[x-article] [${i + 1}/${sortedImages.length}] Inserting image at placeholder: ${img.placeholder}`);

        // Helper to select placeholder with retry
        const selectPlaceholder = async (maxRetries = 3): Promise<boolean> => {
          for (let attempt = 1; attempt <= maxRetries; attempt++) {
            // Find, scroll to, and select the placeholder text in DraftEditor
            await cdp!.send('Runtime.evaluate', {
              expression: `(() => {
                const editor = document.querySelector('.DraftEditor-editorContainer [data-contents="true"]');
                if (!editor) return false;

                const placeholder = ${JSON.stringify(img.placeholder)};

                // Search through all text nodes in the editor
                const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT, null, false);
                let node;

                while ((node = walker.nextNode())) {
                  const text = node.textContent || '';
                  let searchStart = 0;
                  let idx;
                  // Search for exact match (not prefix of longer placeholder like XIMGPH_1 in XIMGPH_10)
                  while ((idx = text.indexOf(placeholder, searchStart)) !== -1) {
                    const afterIdx = idx + placeholder.length;
                    const charAfter = text[afterIdx];
                    // Exact match if next char is not a digit (XIMGPH_1 should not match XIMGPH_10)
                    if (charAfter === undefined || !/\\d/.test(charAfter)) {
                      // Found exact placeholder - scroll to it first
                      const parentElement = node.parentElement;
                      if (parentElement) {
                        parentElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      }

                      // Select it
                      const range = document.createRange();
                      range.setStart(node, idx);
                      range.setEnd(node, idx + placeholder.length);
                      const sel = window.getSelection();
                      sel.removeAllRanges();
                      sel.addRange(range);
                      return true;
                    }
                    searchStart = afterIdx;
                  }
                }
                return false;
              })()`,
            }, { sessionId });

            // Wait for scroll and selection to settle
            await sleep(800);

            // Verify selection matches the placeholder
            const selectionCheck = await cdp!.send<{ result: { value: string } }>('Runtime.evaluate', {
              expression: `window.getSelection()?.toString() || ''`,
              returnByValue: true,
            }, { sessionId });

            const selectedText = selectionCheck.result.value.trim();
            if (selectedText === img.placeholder) {
              console.log(`[x-article] Selection verified: "${selectedText}"`);
              return true;
            }

            if (attempt < maxRetries) {
              console.log(`[x-article] Selection attempt ${attempt} got "${selectedText}", retrying...`);
              await sleep(500);
            } else {
              console.warn(`[x-article] Selection failed after ${maxRetries} attempts, got: "${selectedText}"`);
            }
          }
          return false;
        };

        // Try to select the placeholder
        const selected = await selectPlaceholder(3);
        if (!selected) {
          console.warn(`[x-article] Skipping image - could not select placeholder: ${img.placeholder}`);
          continue;
        }

        console.log(`[x-article] Copying image: ${path.basename(img.localPath)}`);

        // Copy image to the system clipboard. X only persists article media
        // reliably when it receives a real paste gesture from the browser.
        if (!copyImageToClipboard(img.localPath)) {
          console.warn(`[x-article] Failed to copy image to clipboard`);
          continue;
        }

        // Wait for clipboard to be fully ready before touching the editor.
        await sleep(1000);

        // Step 1: Delete the selected placeholder text while preserving the
        // collapsed selection at that exact insertion point.
        console.log(`[x-article] Deleting placeholder...`);
        const deleteResult = await cdp.send<{ result: { value: boolean } }>('Runtime.evaluate', {
          expression: `(() => {
            const sel = window.getSelection();
            if (!sel || sel.isCollapsed) return false;
            if (document.execCommand('delete', false)) return true;
            document.execCommand('insertText', false, '');
            return true;
          })()`,
          returnByValue: true,
        }, { sessionId });
        if (!deleteResult.result.value) {
          console.warn(`[x-article] Placeholder delete command did not report success`);
        }
        await sleep(500);

        // Verify placeholder was deleted
        const placeholderGone = await cdp.send<{ result: { value: boolean } }>('Runtime.evaluate', {
          expression: `(() => {
            const editor = document.querySelector('.DraftEditor-editorContainer [data-contents="true"]');
            if (!editor) return true;
            const text = editor.innerText;
            const placeholder = ${JSON.stringify(img.placeholder)};
            const regex = new RegExp(placeholder + '(?!\\\\d)');
            return !regex.test(text);
          })()`,
          returnByValue: true,
        }, { sessionId });

        if (!placeholderGone.result.value) {
          console.warn(`[x-article] Placeholder may not have been deleted, trying input events...`);
          await selectPlaceholder(1);
          await sleep(300);
          await cdp.send('Runtime.evaluate', {
            expression: `(() => {
              const editor = document.querySelector('.DraftEditor-editorContainer [contenteditable="true"]');
              if (!editor) return;
              const beforeEvent = new InputEvent('beforeinput', {
                inputType: 'deleteContentBackward',
                bubbles: true,
                cancelable: true,
              });
              editor.dispatchEvent(beforeEvent);
              const inputEvent = new InputEvent('input', {
                inputType: 'deleteContentBackward',
                bubbles: true,
              });
              editor.dispatchEvent(inputEvent);
            })()`,
          }, { sessionId });
          await sleep(500);
        } else {
          console.log(`[x-article] Placeholder deleted successfully`);
        }

        const editorImageCountExpression = `(() => {
          const editor = document.querySelector('.DraftEditor-editorContainer [data-contents="true"]')
            || document.querySelector('.DraftEditor-editorContainer');
          if (!editor) return 0;
          return editor.querySelectorAll([
            'section[data-block="true"][contenteditable="false"] img',
            'img[src^="blob:https://x.com"]',
            'img[src*="pbs.twimg.com/media"]'
          ].join(',')).length;
        })()`;

        const editorImagesReadyExpression = `(() => {
          const editor = document.querySelector('.DraftEditor-editorContainer [data-contents="true"]')
            || document.querySelector('.DraftEditor-editorContainer');
          if (!editor) return false;
          const images = [...editor.querySelectorAll([
            'section[data-block="true"][contenteditable="false"] img',
            'img[src^="blob:https://x.com"]',
            'img[src*="pbs.twimg.com/media"]'
          ].join(','))];
          if (images.length === 0) return false;
          return images.every((img) => img.complete !== false && img.naturalWidth > 0 && img.getBoundingClientRect().width > 0);
        })()`;

        // Step 2: Count existing image blocks before paste
        const imgCountBefore = await cdp.send<{ result: { value: number } }>('Runtime.evaluate', {
          expression: editorImageCountExpression,
          returnByValue: true,
        }, { sessionId });

        // Step 3: Insert image with a real Cmd+V/Ctrl+V. Synthetic
        // ClipboardEvent creates transient blob nodes but does not reliably
        // update X Articles' saved content state or cursor position.
        await cdp.send('Target.activateTarget', { targetId: page.targetId });
        await cdp.send('Page.bringToFront', {}, { sessionId });
        await sleep(300);
        console.log(`[x-article] Pasting image...`);
        if (pasteFromClipboard('Google Chrome', 5, 1000)) {
          console.log(`[x-article] Image pasted: ${path.basename(img.localPath)}`);
        } else {
          console.warn(`[x-article] Failed to paste image after retries`);
        }

        // Step 4: Verify image appeared in editor
        console.log(`[x-article] Verifying image upload...`);
        const expectedImgCount = imgCountBefore.result.value + 1;
        let imgUploadOk = false;
        const imgWaitStart = Date.now();
        while (Date.now() - imgWaitStart < 45_000) {
          const r = await cdp!.send<{ result: { value: number } }>('Runtime.evaluate', {
            expression: editorImageCountExpression,
            returnByValue: true,
          }, { sessionId });
          if (r.result.value >= expectedImgCount) {
            imgUploadOk = true;
            break;
          }
          await sleep(1000);
        }

        if (imgUploadOk) {
          console.log(`[x-article] Image block detected (${expectedImgCount} image block(s))`);

          const readyWaitStart = Date.now();
          while (Date.now() - readyWaitStart < 15_000) {
            const ready = await cdp!.send<{ result: { value: boolean } }>('Runtime.evaluate', {
              expression: editorImagesReadyExpression,
              returnByValue: true,
            }, { sessionId });
            if (ready.result.value) break;
            await sleep(500);
          }

          // X Articles first inserts a local blob, then uploads/saves it in
          // the background. Moving to the next placeholder too quickly can
          // make DraftEditor lose the media block, so keep a deliberate pause.
          console.log('[x-article] Waiting for X media upload/autosave to settle...');
          await sleep(15_000);
        } else {
          console.warn(`[x-article] Image upload not detected after 45s`);
          if (i === 0) {
            console.error('[x-article] First image paste failed. Run check-paste-permissions.ts to diagnose.');
          }
          await sleep(5000);
        }
      }

      console.log('[x-article] All images processed.');

      // Final verification: check placeholder residue and image count
      console.log('[x-article] Running post-composition verification...');
      const finalEditorContent = await cdp.send<{ result: { value: string } }>('Runtime.evaluate', {
        expression: `document.querySelector('.DraftEditor-editorContainer [data-contents="true"]')?.innerText || ''`,
        returnByValue: true,
      }, { sessionId });

      const remainingPlaceholders: string[] = [];
      for (const img of parsed.contentImages) {
        const regex = new RegExp(img.placeholder + '(?!\\d)');
        if (regex.test(finalEditorContent.result.value)) {
          remainingPlaceholders.push(img.placeholder);
        }
      }

      const finalImgCount = await cdp.send<{ result: { value: number } }>('Runtime.evaluate', {
        expression: `(() => {
          const editor = document.querySelector('.DraftEditor-editorContainer [data-contents="true"]')
            || document.querySelector('.DraftEditor-editorContainer');
          if (!editor) return 0;
          return editor.querySelectorAll([
            'section[data-block="true"][contenteditable="false"] img',
            'img[src^="blob:https://x.com"]',
            'img[src*="pbs.twimg.com/media"]'
          ].join(',')).length;
        })()`,
        returnByValue: true,
      }, { sessionId });

      const expectedCount = parsed.contentImages.length;
      const actualCount = finalImgCount.result.value;

      if (remainingPlaceholders.length > 0 || actualCount < expectedCount) {
        console.warn('[x-article] ⚠ POST-COMPOSITION CHECK FAILED:');
        if (remainingPlaceholders.length > 0) {
          console.warn(`[x-article]   Remaining placeholders: ${remainingPlaceholders.join(', ')}`);
        }
        if (actualCount < expectedCount) {
          console.warn(`[x-article]   Image count: expected ${expectedCount}, found ${actualCount}`);
        }
        console.warn('[x-article]   Please check the article before publishing.');
      } else {
        console.log(`[x-article] ✓ Verification passed: ${actualCount} image(s), no remaining placeholders.`);
      }
    }

    // Before preview: blur editor to trigger save
    console.log('[x-article] Triggering content save...');
    await cdp.send('Runtime.evaluate', {
      expression: `(() => {
        // Blur editor to trigger any pending saves
        const editor = document.querySelector('.DraftEditor-editorContainer [contenteditable="true"]');
        if (editor) {
          editor.blur();
        }
        // Also click elsewhere to ensure focus is lost
        document.body.click();
      })()`,
    }, { sessionId });
    await sleep(15_000);

    // Click Preview button
    console.log('[x-article] Opening preview...');
    const previewSelectors = JSON.stringify(I18N_SELECTORS.previewButton);
    const previewClicked = await cdp.send<{ result: { value: boolean } }>('Runtime.evaluate', {
      expression: `(() => {
        const selectors = ${previewSelectors};
        for (const sel of selectors) {
          const el = document.querySelector(sel);
          if (el) { el.click(); return true; }
        }
        return false;
      })()`,
      returnByValue: true,
    }, { sessionId });

    if (previewClicked.result.value) {
      console.log('[x-article] Preview opened');
      await sleep(3000);
    } else {
      console.log('[x-article] Preview button not found');
    }

    if (options.screenshotPath) {
      console.log(`[x-article] Capturing preview screenshot: ${options.screenshotPath}`);
      await mkdir(path.dirname(options.screenshotPath), { recursive: true });
      const screenshot = await cdp.send<{ data: string }>('Page.captureScreenshot', {
        format: 'png',
        captureBeyondViewport: true,
        fromSurface: true,
      }, { sessionId, timeoutMs: 30_000 });
      await writeFile(options.screenshotPath, Buffer.from(screenshot.data, 'base64'));
      console.log('[x-article] Screenshot saved');
    }

    // Check for publish button
    if (submit) {
      console.log('[x-article] Publishing...');
      const publishSelectors = JSON.stringify(I18N_SELECTORS.publishButton);
      await cdp.send('Runtime.evaluate', {
        expression: `(() => {
          const selectors = ${publishSelectors};
          for (const sel of selectors) {
            const el = document.querySelector(sel);
            if (el && !el.disabled) { el.click(); return true; }
          }
          return false;
        })()`,
      }, { sessionId });
      await sleep(3000);
      console.log('[x-article] Article published!');
    } else {
      console.log('[x-article] Article composed (draft mode).');
      console.log('[x-article] Browser remains open for manual review.');
    }

  } finally {
    // Disconnect CDP but keep browser open
    if (cdp) {
      cdp.close();
    }
    // Don't kill Chrome - let user review and close manually
  }
}

function printUsage(): never {
  console.log(`Publish Markdown article to X (Twitter) Articles

Usage:
  npx -y bun x-article.ts <markdown_file> [options]

Options:
  --title <title>     Override title
  --cover <image>     Override cover image
  --submit            Actually publish (default: draft only)
  --profile <dir>     Chrome profile directory
  --cdp-url <url>     Existing CDP endpoint, e.g. http://127.0.0.1:9222
  --connect-only      Do not launch Chrome if no debug session is found
  --screenshot <path> Save a preview screenshot after composing
  --help              Show this help

Markdown frontmatter:
  ---
  title: My Article Title
  cover_image: /path/to/cover.jpg
  ---

Example:
  npx -y bun x-article.ts article.md
  npx -y bun x-article.ts article.md --cover ./hero.png
  npx -y bun x-article.ts article.md --submit
`);
  process.exit(0);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    printUsage();
  }

  let markdownPath: string | undefined;
  let title: string | undefined;
  let coverImage: string | undefined;
  let submit = false;
  let profileDir: string | undefined;
  let connectOnly = false;
  let cdpUrl: string | undefined;
  let screenshotPath: string | undefined;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!;
    if (arg === '--title' && args[i + 1]) {
      title = args[++i];
    } else if (arg === '--cover' && args[i + 1]) {
      const raw = args[++i]!;
      coverImage = path.isAbsolute(raw) ? raw : path.resolve(process.cwd(), raw);
    } else if (arg === '--submit') {
      submit = true;
    } else if (arg === '--profile' && args[i + 1]) {
      profileDir = args[++i];
    } else if (arg === '--cdp-url' && args[i + 1]) {
      cdpUrl = args[++i];
    } else if (arg === '--connect-only') {
      connectOnly = true;
    } else if (arg === '--screenshot' && args[i + 1]) {
      const raw = args[++i]!;
      screenshotPath = path.isAbsolute(raw) ? raw : path.resolve(process.cwd(), raw);
    } else if (!arg.startsWith('-')) {
      markdownPath = arg;
    }
  }

  if (!markdownPath) {
    console.error('Error: Markdown file path required');
    process.exit(1);
  }

  if (!fs.existsSync(markdownPath)) {
    console.error(`Error: File not found: ${markdownPath}`);
    process.exit(1);
  }

  await publishArticle({ markdownPath, title, coverImage, submit, profileDir, connectOnly, cdpUrl, screenshotPath });
}

await main().catch((err) => {
  console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
