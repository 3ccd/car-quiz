import type { Car } from "./types";

const groups = [
  ["kei-hatch", "n_wgn n_one life wagon_r alto alto_lapin kei move mira cast opti vivio minica ek_wagon"],
  ["kei-tall", "n_box spacia tanto move_canbus wake ek_space"],
  ["kei-suv", "hustler jimny taft delica_mini"],
  ["kei-van", "n-van vamos every hijet_cargo"],
  ["kei-truck", "acty_truck carry hijet_track sambar_track"],
  ["hatch", "vitz aqua fit swift note march boon mazda_2 polo up mni the_beetle"],
  ["tall-hatch", "roomy sorio cube b_class 2_series_active_tourer golf_touran"],
  ["sport-hatch", "golf 1_series a_class a3_sports civic impreza_sport mazda_3_fastback lexus_ct leaf"],
  ["small-mpv", "sienta freed"],
  ["minivan", "voxy step_wgn serena delica_d_5 odyssey estima"],
  ["luxury-van", "alphard elysion elgrand v_class"],
  ["van", "hiace_van liteace_van caravan vanette delica"],
  ["small-suv", "vezel cx-30 cx-3 escudo lexus_ux lexus_lbx gla_class t_roc t_cross x1 mini_countryman q2 q3"],
  ["suv", "harrier rav4 x-trail cx-5 forester lexus_nx lexus_rx glc tiguan x3"],
  ["large-suv", "pajero lexus_lx touareg x5 q7 cayene"],
  ["wagon", "shuttle wingroad legacy_touring_wgn levorg outback golf_variant passat_variant c_class_wgn e_class_wgn 3_series_touring 5_series_touring a4_avant a6_avant"],
  ["sedan", "corolla accord civic_ferio bluebird skyline axela impreza_g4 legacy_b4 lancer galant mirage_sedan lexus_is lexus_es c_class passat 3_series a4 a3_sedan"],
  ["luxury-sedan", "lexus_ls lexus_gs s_class e_class 5_series 7_series a8 a6"],
  ["fastback", "prius cla_class cls_class 4_series_gran_coupe panamera"],
  ["coupe", "lexus_lc lexus_rc 3_series_coupe tt 911_serise 718_cayman"],
  ["roadster", "roadster mni_convertible mini_roadstar boxter"],
] as const;

const relatedShapes = [
  ["kei-hatch", "kei-tall"], ["kei-tall", "kei-van"], ["kei-suv", "small-suv"],
  ["hatch", "sport-hatch", "tall-hatch"], ["tall-hatch", "small-mpv", "minivan", "luxury-van"],
  ["minivan", "luxury-van", "van"], ["small-suv", "suv", "large-suv"],
  ["sedan", "luxury-sedan", "fastback"], ["fastback", "coupe"], ["coupe", "roadster"],
];

const shapeBySlug = new Map<string, string>(
  groups.flatMap(([shape, slugs]) => slugs.split(" ").map((slug) => [slug, shape] as const)),
);


const extra: Record<string,string> = {
  van:"regius_ace townace nv350_caravan bongo_van", minivan:"noah estima_emina delica_space_gear",
  "luxury-van":"vellfire", "kei-van":"acty every_wagon nv100_clipper clipper_rio atrai atrai_wagon scrum sambar sambar_wgn sambar_van minicab townbox",
  "kei-hatch":"dayz mira_e_s carol stella pleo", "kei-tall":"roox dayz_roox flair_wagon",
  "kei-suv":"jimny_sierra", hatch:"demio yaris", "small-mpv":"wish", "suv":"chr raize", "large-suv":"prado cayene_coupe", "coupe":"supra 86", "kei-truck":"titan bongo_track minicab_track",
  "luxury-sedan":"lexus_gs_hybrid ls_hybrid crown aristo celsior", "small-suv":"mini_crossover mini_paceman",
  wagon:"mini_clubman", sedan:"s4 camry markx sai", roadster:"911_serise_cabriolet"
};
for (const [shape, ids] of Object.entries(extra)) for (const id of ids.split(" ")) shapeBySlug.set(id,shape);

const families = [
  "regius_ace hiace_van", "liteace_van townace bongo_van vanette delica", "voxy noah", "alphard vellfire",
  "estima estima_emina", "civic civic_ferio", "acty acty_truck", "every every_wagon nv100_clipper clipper_rio scrum minicab townbox",
  "jimny jimny_sierra", "caravan nv350_caravan", "dayz ek_wagon", "roox dayz_roox ek_space delica_mini",
  "hijet_cargo hijet_track atrai atrai_wagon sambar sambar_wgn sambar_van sambar_track", "mira mira_e_s pleo",
  "move move_canbus stella", "alto alto_lapin carol", "mazda_2 demio", "spacia flair_wagon",
  "carry minicab_track", "legacy_touring_wgn legacy_b4 outback", "impreza_sport impreza_g4",
  "lexus_gs lexus_gs_hybrid", "lexus_ls ls_hybrid", "c_class c_class_wgn", "e_class e_class_wgn",
  "golf golf_variant golf_touran", "passat passat_variant", "3_series 3_series_coupe 3_series_touring",
  "5_series 5_series_touring", "mni mni_convertible mini_roadstar", "mini_crossover mini_countryman mini_paceman",
  "a3_sedan a3_sports", "a4 a4_avant s4", "a6 a6_avant", "911_serise 911_serise_cabriolet", "cayene cayene_coupe",
].map(row=>row.split(" "));
const slug = (car:Car) => car.id.split("/").at(-1)!;
export const family = (car:Car) => families.find(group=>group.includes(slug(car)))?.[0] ?? slug(car);
export function similarity(car: Car, candidate: Car): number {
  if (family(car) === family(candidate) || candidate.model === car.model) return 0;
  const a = shapeBySlug.get(slug(car)), b = shapeBySlug.get(slug(candidate));
  if (!a || !b) return 0;
  if (a === b) return 2;
  return relatedShapes.some(set=>set.includes(a) && set.includes(b)) ? 1 : 0;
}
