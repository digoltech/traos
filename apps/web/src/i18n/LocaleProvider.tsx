"use client";

import {
  createContext,
  useContext,
  useEffect,
  useCallback,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import {
  formatLocalizedDate,
  formatLocalizedNumber,
  translate,
  type Locale,
} from "./dictionaries";

const LocaleContext = createContext<Locale>("en");
const localizedAttributes = [
  "aria-label",
  "title",
  "placeholder",
  "alt",
] as const;
const excludedTextParents = new Set([
  "SCRIPT",
  "STYLE",
  "NOSCRIPT",
  "CODE",
  "PRE",
  "TEXTAREA",
]);
const textSources = new WeakMap<Text, string>();
const titleSources = new WeakMap<HTMLTitleElement, string>();

function translatedText(source: string, locale: Locale) {
  const key = source.trim().replace(/\s+/g, " ");
  const translated = translate(locale, key);
  if (translated === key) return source;
  const leading = source.match(/^\s*/)?.[0] ?? "";
  const trailing = source.match(/\s*$/)?.[0] ?? "";
  return `${leading}${translated}${trailing}`;
}

function LocalizedAttributes({ locale }: { locale: Locale }) {
  useEffect(() => {
    function localizeTitle() {
      const title = document.querySelector<HTMLTitleElement>("head title");
      if (!title) return;
      const value = title.textContent ?? "";
      let source = titleSources.get(title);
      const versions = source
        ? (["en", "hi", "gu"] as const).map((candidate) =>
            translatedTitle(source!, candidate),
          )
        : [];
      if (!source || !versions.includes(value)) {
        source = value;
        titleSources.set(title, source);
      }
      const next = translatedTitle(source, locale);
      if (next !== value) title.textContent = next;
    }
    function localizeText(node: Text) {
      const parent = node.parentElement;
      if (
        !parent ||
        excludedTextParents.has(parent.tagName) ||
        parent.isContentEditable
      ) return;
      const value = node.nodeValue ?? "";
      if (!value.trim()) return;
      let source = textSources.get(node);
      if (
        !source ||
        !(["en", "hi", "gu"] as const).some(
          (candidate) => translatedText(source!, candidate) === value,
        )
      ) {
        source = value;
        textSources.set(node, source);
      }
      const next = translatedText(source, locale);
      if (next !== value) node.nodeValue = next;
    }
    function localize(element: Element) {
      for (const name of localizedAttributes) {
        const value = element.getAttribute(name);
        if (!value) continue;
        const sourceAttribute = `data-i18n-source-${name.replaceAll("-", "")}`;
        let source = element.getAttribute(sourceAttribute);
        if (!source && locale === "en") continue;
        if (
          !source ||
          !(["en", "hi", "gu"] as const).some(
            (candidate) => translate(candidate, source ?? "") === value,
          )
        ) {
          source = value;
          element.setAttribute(sourceAttribute, source);
        }
        const translated = translate(locale, source);
        if (translated !== value) element.setAttribute(name, translated);
      }
    }
    function scan(root: Element) {
      localize(root);
      root
        .querySelectorAll("[aria-label], [title], [placeholder], [alt]")
        .forEach(localize);
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let node: Node | null;
      while ((node = walker.nextNode())) localizeText(node as Text);
    }
    scan(document.body);
    localizeTitle();
    const headObserver = new MutationObserver(localizeTitle);
    headObserver.observe(document.head, {
      subtree: true,
      childList: true,
      characterData: true,
    });
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        if (record.type === "attributes") localize(record.target as Element);
        else if (record.type === "characterData")
          localizeText(record.target as Text);
        else {
          for (const node of record.addedNodes) {
            if (node instanceof Element) scan(node);
            else if (node instanceof Text) localizeText(node);
          }
        }
      }
    });
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: [...localizedAttributes],
    });
    return () => {
      observer.disconnect();
      headObserver.disconnect();
    };
  }, [locale]);
  return null;
}

function translatedTitle(source: string, locale: Locale) {
  if (source.includes(" | "))
    return source
      .split(" | ")
      .map((part) => translate(locale, part))
      .join(" | ");
  return translate(locale, source);
}

export function LocaleProvider({
  locale,
  children,
}: {
  locale: Locale;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const activeLocale = pathname === "/" ? "en" : locale;

  useEffect(() => {
    document.documentElement.lang = activeLocale;
  }, [activeLocale]);

  return (
    <LocaleContext.Provider value={activeLocale}>
      <LocalizedAttributes locale={activeLocale} />
      {children}
    </LocaleContext.Provider>
  );
}

export function useLocale() {
  return useContext(LocaleContext);
}

export function useTranslations() {
  const locale = useLocale();
  return useCallback((key: string) => translate(locale, key), [locale]);
}

export function useLocaleFormat() {
  const locale = useLocale();
  return {
    date: (
      value: Date | string | number,
      options?: Intl.DateTimeFormatOptions,
    ) => formatLocalizedDate(locale, value, options),
    number: (value: number, options?: Intl.NumberFormatOptions) =>
      formatLocalizedNumber(locale, value, options),
  };
}
