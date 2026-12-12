"use client";
import { useTranslations } from "@/i18n/provider";
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AbilityIcon } from "./ability-icon";
import { HeroAbilityPreview } from "./hero-reference-text";
import { HoverTooltip } from "./ui/hover-tooltip";
const sections = [
  ["abilities", "技能"],
  ["facets", "命石"],
  ["lore", "英雄故事"],
] as const;

type Skill = { internalName: string; name: string };

function readingRow(skills: readonly Skill[], top: number) {
  // Switch as the next heading enters the upper part of the reading area.
  const line = top + Math.min(110, window.innerHeight * 0.15);
  const row: string[] = [];
  let rowTop = -Infinity;
  for (const { internalName } of skills) {
    const card = document.getElementById(`skill-${internalName}`);
    if (!card) continue;
    const rect = card.getBoundingClientRect();
    if (rect.top > line) break;
    if (rect.bottom <= top) continue;
    if (rect.top > rowTop + 2) {
      row.length = 0;
      rowTop = rect.top;
    }
    row.push(card.id);
  }
  return row;
}

export function HeroSectionNav({
  skills,
  assetVersion,
}: {
  skills: readonly Skill[];
  assetVersion: string;
}) {
  const t = useTranslations();
  const nav = useRef<HTMLElement>(null);
  const shortcuts = useRef<HTMLDivElement>(null);
  const chosen = useRef("abilities");
  const clicked = useRef<string | null>(null);
  const [active, setActive] = useState("abilities");
  const [activeSkill, setActiveSkill] = useState<string>();

  useLayoutEffect(() => {
    const rail = shortcuts.current;
    if (!rail || !activeSkill) return;
    const reveal = () => {
      const link = rail.querySelector('[aria-current="location"]');
      if (!link || rail.scrollWidth <= rail.clientWidth) return;
      const bounds = rail.getBoundingClientRect();
      const icon = link.getBoundingClientRect();
      // Scroll only the icon strip. scrollIntoView can move the page as well.
      if (icon.left < bounds.left || icon.right > bounds.right)
        rail.scrollLeft +=
          icon.left - bounds.left - (bounds.width - icon.width) / 2;
    };
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(rail);
    return () => observer.disconnect();
  }, [activeSkill]);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      // Later server-rendered sections may arrive after the nav hydrates.
      const nodes = sections.map(([id]) => document.getElementById(id));
      const scrollPadding =
        parseFloat(
          getComputedStyle(document.documentElement).scrollPaddingTop,
        ) || 0;
      // Hash anchors stop at their CSS scroll margin, below the sticky nav.
      // Include that position so the scroll observer retains the clicked tab.
      const navBottom = nav.current?.getBoundingClientRect().bottom ?? 76;
      const line =
        Math.max(
          navBottom + 20,
          ...nodes.map((node) =>
            node
              ? (parseFloat(getComputedStyle(node).scrollMarginTop) || 0) +
                scrollPadding
              : 0,
          ),
        ) + 2;
      const visible = nodes.map((node, index) => ({
        id: sections[index][0],
        top: node?.getBoundingClientRect().top ?? Infinity,
      }));
      const passed = visible.filter((section) => section.top <= line);
      const closest = Math.max(...passed.map((section) => section.top));
      // Adjacent desktop columns share a heading position; retain the clicked tab.
      const row = passed.filter(
        (section) => Math.abs(section.top - closest) < 2,
      );
      let next: string =
        row.find((section) => section.id === chosen.current)?.id ??
        row[0]?.id ??
        "abilities";
      const target = clicked.current
        ? document.getElementById(clicked.current)
        : null;
      const targetTop = target?.getBoundingClientRect().top ?? Infinity;
      const atBottom =
        window.scrollY > 0 &&
        window.scrollY + window.innerHeight >=
          document.documentElement.scrollHeight - 2;
      // Dragging the scrollbar does not emit wheel or touch events. Once the
      // heading leaves the reading line, a visible old hash must not pin it.
      const requested =
        target &&
        targetTop >= navBottom - 2 &&
        (targetTop <= line || (atBottom && targetTop < window.innerHeight))
          ? target
          : null;
      if (requested) {
        // Native hash scrolling can stop short near the page end or as streamed
        // content settles. Keep the visible requested heading selected until
        // the reader scrolls, rather than selecting the preceding section.
        next = requested.id.startsWith("skill-") ? "abilities" : requested.id;
      } else if (atBottom) {
        next = "lore";
      }
      chosen.current = next;
      setActive(next);
      if (next !== "abilities") {
        setActiveSkill(undefined);
      } else if (requested?.id.startsWith("skill-")) {
        // Shadowraze has three fragment targets but only one shortcut.
        const group = requested.closest("[data-ability-group]");
        setActiveSkill(group?.querySelector("article")?.id ?? requested.id);
      } else {
        const row = readingRow(skills, navBottom);
        setActiveSkill((previous) =>
          previous && row.includes(previous) ? previous : row[0],
        );
      }
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const hash = () => {
      const id = window.location.hash.slice(1);
      if (id.startsWith("skill-")) {
        chosen.current = "abilities";
        clicked.current = id;
      } else if (sections.some(([section]) => section === id)) {
        chosen.current = id;
        clicked.current = id;
      }
      schedule();
    };
    const manualScroll = () => {
      clicked.current = null;
      schedule();
    };
    const keyboardScroll = (event: KeyboardEvent) => {
      if (
        [
          "ArrowDown",
          "ArrowUp",
          "PageDown",
          "PageUp",
          "Home",
          "End",
          " ",
        ].includes(event.key)
      )
        manualScroll();
    };
    window.addEventListener("wheel", manualScroll, { passive: true });
    window.addEventListener("touchmove", manualScroll, { passive: true });
    window.addEventListener("keydown", keyboardScroll);
    const observer = new ResizeObserver(schedule);
    if (nav.current?.parentElement) observer.observe(nav.current.parentElement);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    window.addEventListener("hashchange", hash);
    hash();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("wheel", manualScroll);
      window.removeEventListener("touchmove", manualScroll);
      window.removeEventListener("keydown", keyboardScroll);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("hashchange", hash);
    };
  }, [skills]);
  function choose(section: string, target = section) {
    chosen.current = section;
    clicked.current = target;
    setActive(section);
    // A repeated click on the same fragment need not fire scroll or hashchange.
    if (target.startsWith("skill-")) setActiveSkill(target);
    else if (section !== "abilities") setActiveSkill(undefined);
  }
  return (
    <nav ref={nav} aria-label={t("英雄详情")} className="game-tabs">
      {sections.map(([id, title]) => (
        <Fragment key={id}>
          <a
            href={`#${id}`}
            aria-current={active === id ? "location" : undefined}
            onClick={() => choose(id)}
          >
            {t(title)}
          </a>
          {id === "abilities" && skills.length > 0 && (
            <div
              ref={shortcuts}
              className="hero-skill-shortcuts"
              role="group"
              aria-label={t("英雄技能")}
            >
              {skills.map(({ internalName, name }) => (
                <HoverTooltip
                  key={internalName}
                  href={`#skill-${internalName}`}
                  linkProps={{
                    "aria-label": name,
                    "aria-current":
                      activeSkill === `skill-${internalName}`
                        ? "location"
                        : undefined,
                    onClick: () => choose(id, `skill-${internalName}`),
                  }}
                  avoidAnchor
                  width={500}
                  switchDelay={75}
                  content={
                    <div className="hero-detail max-h-[calc(100dvh-148px)] overflow-y-auto overscroll-contain">
                      <HeroAbilityPreview internalName={internalName} />
                    </div>
                  }
                >
                  <AbilityIcon
                    internalName={internalName}
                    name={name}
                    assetVersion={assetVersion}
                    compact
                  />
                </HoverTooltip>
              ))}
            </div>
          )}
        </Fragment>
      ))}
    </nav>
  );
}
