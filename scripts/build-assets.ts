// 料理別プレースホルダーSVG と docs/image-prompts.md を生成する
import { writeFileSync } from "node:fs";
import { ITEMS } from "../supabase/seed/menu";

const bowl = `<ellipse cx="200" cy="118" rx="92" ry="26" fill="#fff"/><path d="M108 118c0 52 40 78 92 78s92-26 92-78" fill="#fff"/><ellipse cx="200" cy="118" rx="78" ry="19" fill="#cfe3d8"/>`;
const plate = `<ellipse cx="200" cy="146" rx="112" ry="44" fill="#fff"/><ellipse cx="200" cy="142" rx="82" ry="28" fill="#cfe3d8"/>`;
const cup = `<path d="M158 76h84l-10 120h-64z" fill="#fff"/><path d="M163 104h74l-7 86h-60z" fill="#cfe3d8"/>`;
const shape: Record<string, string> = { dimsum: plate, rice: bowl, soup: bowl, side: plate, single: plate, drink: cup };
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
for (const m of ITEMS) {
  const size = m.zh[0].length > 9 ? 22 : 28;
  writeFileSync(new URL(`../public/placeholders/${m.id}.svg`, import.meta.url),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" role="img" aria-label="${esc(m.zh[0])} Photo coming soon"><rect width="400" height="300" fill="#dcebe3"/>${shape[m.cat]}<text x="200" y="244" text-anchor="middle" font-family="'Noto Sans TC','PingFang TC',sans-serif" font-size="${size}" font-weight="700" fill="#143d32">${esc(m.zh[0])}</text><text x="200" y="272" text-anchor="middle" font-family="sans-serif" font-size="15" fill="#3c6457">Photo coming soon</text></svg>\n`);
}

const look: Record<string, string> = {
  roubao: "two fluffy white steamed pork buns with pleated tops, one torn open to show the juicy pork filling",
  guabao: "a folded white steamed bun filled with a slice of glossy braised pork belly, pickled mustard greens, peanut powder and cilantro",
  fantuan_plain: "a cylindrical Taiwanese glutinous rice roll cut in half, showing fried dough stick, pork floss and preserved radish",
  fantuan_sig: "a thick Taiwanese glutinous rice roll cut in half, showing braised pork belly, fried dough stick and pork floss",
  guotie: "five elongated pan-fried dumplings with golden crisp bottoms, lined up on a plate",
  shuijiao: "ten plump boiled dumplings on a simple plate, with a small dish of soy dipping sauce",
  hongyou: "eight pork wontons in red chili oil with sesame seeds and a little chopped scallion, in a shallow bowl",
  rouzao_s: "a small bowl of white rice topped with glossy soy-braised minced pork and fried shallots",
  rouzao_l: "a large bowl of white rice generously topped with glossy soy-braised minced pork and fried shallots",
  chicken: "a bowl of white rice topped with hand-shredded poached chicken, light golden chicken oil and fried shallots",
  kongrou: "a bowl of white rice topped with one thick slice of soy-braised pork belly with visible layers and dark glossy sauce",
  dapao: "stir-fried minced pork with basil, red chili and garlic beside white rice",
  seafood_congee: "a bowl of Taiwanese rice congee with shrimp, squid, clams, fish pieces, chopped celery and fried shallots",
  fishball: "a bowl of clear soup with white fish balls, chopped celery and scallion",
  gongwan: "a bowl of clear soup with light brown Taiwanese pork balls, chopped celery and scallion",
  mixball: "a bowl of clear soup with both white fish balls and light brown pork balls, chopped celery and scallion",
  seafood_soup: "a bowl of clear seafood soup with shrimp, squid, clams, fish pieces and ginger strips",
  egg_full: "one fried egg with a fully set yolk and lightly crisp edges on a small plate",
  egg_half: "one fried egg with a glossy runny yolk on a small plate",
  ludan: "one brown soy-braised egg cut in half on a small dish",
  caipudan: "a round Taiwanese preserved radish omelette, golden brown, cut into wedges",
  luwan_tofu: "one braised meatball and one piece of fried tofu in dark braising sauce on a small dish",
  luwan: "one braised meatball in dark braising sauce on a small dish",
  tofu: "one piece of fried tofu soaked in dark braising sauce on a small dish",
  kongrou_single: "one thick slice of soy-braised pork belly with glossy sauce on a small plate",
  rice: "a small bowl of plain steamed white rice",
  soymilk: "a simple cup of creamy off-white soy milk",
  blacktea: "a simple clear cup of amber black tea",
};
writeFileSync(new URL("../docs/image-prompts.md", import.meta.url), `# AI画像生成用プロンプト

- 生成した画像は**イメージ**です。店側画面の設定で「圖片僅供參考」の表示をオンにしたまま使ってください。
- 具材が実物と違う画像は、アレルギーのあるお客様の誤解につながります。店主確認が終わってから生成し、実物と見比べてください。
- 実物の写真が用意できたら、\`/staff/menu\` から差し替えてください。
- 推奨サイズは 4:3（1200×900 以上）です。

${ITEMS.map((m) => {
  if (!look[m.id]) throw new Error(`no prompt for ${m.id}`);
  return `## ${m.id} — ${m.zh[0]}（${m.ja[0]}）\n\n\`\`\`text\nPhotorealistic food photography of ${look[m.id]}. Humble, home-style plating as served in a small neighbourhood eatery in Tainan, Taiwan. Simple everyday tableware on a plain stainless steel or laminate table. Shot from a 45-degree overhead angle, soft natural window light, realistic portion size, 4:3. No text, no logos, no people, no extra garnish or side dishes.\n\`\`\``;
}).join("\n\n")}\n`);
console.log(`${ITEMS.length} placeholders and prompts`);
