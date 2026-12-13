import type { Car } from "./types";

// Catalog slugs grouped by body shape and size. Closely related derivatives and
// visually interchangeable rebadges are left out of the playable deck.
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

export function similarity(car: Car, candidate: Car): number {
  if (candidate.maker === car.maker || candidate.model === car.model) return 0;
  const shape = shapeBySlug.get(car.id.split("/").at(-1) ?? "");
  const otherShape = shapeBySlug.get(candidate.id.split("/").at(-1) ?? "");
  if (!shape || !otherShape) return 0;
  if (shape === otherShape) return 2;
  return relatedShapes.some((set) => set.includes(shape) && set.includes(otherShape)) ? 1 : 0;
}
