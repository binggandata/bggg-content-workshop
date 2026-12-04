import { createStore, get } from "./api";

// 启动信息：我是谁、团队、账号、状态和阶段列表
export const boot = createStore(null);
export async function loadBoot() { const b = await get("/api/boot"); boot.set(b); return b; }
export const isLeader = () => boot.get()?.me?.role === "leader";
