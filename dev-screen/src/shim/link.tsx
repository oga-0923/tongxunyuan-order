import type { AnchorHTMLAttributes } from "react";
import { navigate } from "./router";
export default function Link({ href, ...p }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  return <a {...p} href={href} onClick={(e) => { e.preventDefault(); navigate(href); }} />;
}
