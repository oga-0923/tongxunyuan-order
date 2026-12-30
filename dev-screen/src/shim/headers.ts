type C = { value: string };
const jar = new Map<string, C>([["demo_staff", { value: "1" }]]); // 練習用なので、最初から店員としてログイン済み
export const store = { get: (k: string) => jar.get(k), set: (k: string, value: string) => void jar.set(k, { value }), delete: (k: string) => void jar.delete(k) };
export const cookies = async () => store;
