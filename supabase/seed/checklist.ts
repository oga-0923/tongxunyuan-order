// 店主確認チェックリスト。文言は src/i18n の checklist.<code>。
// 「はい/いいえ」に応じて effects を適用し、該当する材料・タグを confirmed にする。
type Effect = { when: boolean; op: "link" | "tag" | "modifier"; [k: string]: unknown };
const link = (ingredient: string, items: string[]): Effect[] =>
  items.flatMap((item) => [true, false].map((when) => ({ when, op: "link" as const, item, ingredient, presence: when ? "contains" : "not_contains" })));
const tag = (ingredient: string, t: string): Effect[] =>
  [true, false].map((when) => ({ when, op: "tag" as const, ingredient, tag: t, presence: when ? "contains" : "not_contains" }));
const mod = (item: string, modifier: string): Effect[] =>
  [true, false].map((when) => ({ when, op: "modifier" as const, item, modifier, enabled: when }));

const BALLS = ["fishball", "mixball"];
export const CHECKLIST: { code: string; group: number; effects: Effect[] }[] = [
  { code: "lard_rouzao", group: 1, effects: tag("braised_mince", "lard") },
  { code: "lard_shallot", group: 1, effects: tag("fried_shallot", "lard") },
  { code: "lard_chicken_oil", group: 1, effects: tag("chicken_oil", "lard") },
  { code: "wine_kongrou", group: 2, effects: link("rice_wine", ["guabao", "fantuan_sig", "kongrou", "kongrou_single"]) },
  { code: "wine_rouzao", group: 2, effects: link("rice_wine", ["rouzao_s", "rouzao_l"]) },
  { code: "peanut_guabao", group: 3, effects: link("peanut_powder", ["guabao"]) },
  { code: "peanut_hongyou", group: 3, effects: [...link("peanut", ["hongyou"]), ...tag("chili_oil", "peanut")] },
  { code: "floss_fish", group: 4, effects: tag("pork_floss", "fish") },
  { code: "fishball_pork", group: 5, effects: link("fish_ball_pork", BALLS) },
  { code: "dapao_fish_sauce", group: 6, effects: link("fish_sauce", ["dapao"]) },
  { code: "dapao_oyster_sauce", group: 6, effects: link("oyster_sauce", ["dapao"]) },
  { code: "dapao_egg", group: 6, effects: [...link("egg", ["dapao"]), ...mod("dapao", "no_egg")] },
  { code: "shared_braise_ludan", group: 7, effects: link("shared_braise", ["ludan"]) },
  // 滷丸+油豆腐は両方の材料に関わるため、別々の質問にすると後の回答が先の回答を打ち消す。1問にまとめる
  { code: "shared_braise_tofu_luwan", group: 7, effects: link("shared_braise", ["tofu", "luwan", "luwan_tofu"]) },
  { code: "shared_fry", group: 8, effects: link("shared_fry_oil", ["guotie", "dapao", "egg_full", "egg_half", "caipudan"]) },
  { code: "dumpling_cabbage", group: 9, effects: link("cabbage", ["guotie", "shuijiao"]) },
  { code: "dumpling_chives", group: 9, effects: link("garlic_chives", ["guotie", "shuijiao"]) },
  { code: "broth_pork", group: 10, effects: tag("soup_broth", "pork") },
  { code: "broth_beef", group: 10, effects: tag("soup_broth", "beef") },
  { code: "broth_chicken", group: 10, effects: tag("soup_broth", "chicken") },
  { code: "broth_fish", group: 10, effects: tag("soup_broth", "fish") },
  { code: "milk_soymilk", group: 11, effects: link("dairy", ["soymilk"]) },
  { code: "milk_tea", group: 11, effects: link("dairy", ["blacktea"]) },
  { code: "soymilk_hot", group: 11, effects: mod("soymilk", "hot") },
  { code: "soymilk_ice", group: 11, effects: mod("soymilk", "ice") },
  { code: "tea_hot", group: 11, effects: mod("blacktea", "hot") },
  { code: "tea_ice", group: 11, effects: mod("blacktea", "ice") },
];
