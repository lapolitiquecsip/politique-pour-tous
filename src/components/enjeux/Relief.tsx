import { Fragment, type ReactNode } from "react";

/** Les nombres qui comptent (avec leur unité) ressortent au surligneur ; jamais une année ni un numéro d'article. */
const NOMBRE = /((?<![\d,.])(?:\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d+)(?:,\d+)?[ \u00a0\u202f]?(?:%|€|(?:milliards?|millions?|milliers?)(?: d'euros)?|euros|points?|ans(?![a-zé])|mois(?![a-zé])|places|heures|km|tonnes|habitants|personnes|logements|élèves)(?![a-zà-ÿ])|(?<![\d,.])\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?![\d,]))/g;
export function relief(t: string): ReactNode {
  const B = t.split(NOMBRE);
  return B.length < 2 ? t : B.map((x, i) => (i % 2 ? <strong key={i} className="surligne">{x}</strong> : <Fragment key={i}>{x}</Fragment>));
}

/** Coupe un texte en phrases sans casser « M. Dupont », « art. 49 » ou « 3.5 ». */
export const phrases = (t: string) => t.split(/(?<=[a-zà-ÿ0-9%€)»]{2}[.!?]»?)\s+(?=[A-ZÀ-Ý«])/);
