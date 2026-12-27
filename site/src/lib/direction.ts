import type { Language } from "./bank";

/** Which way a language is written: "rtl" when the catalog marks it so. */
export const directionOf = (languages: Language[], code: string): "rtl" | "ltr" => (languages.find((language) => language.code === code)?.rtl ? "rtl" : "ltr");
