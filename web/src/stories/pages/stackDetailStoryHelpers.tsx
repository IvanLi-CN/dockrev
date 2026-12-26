import type { StoryObj } from "@storybook/react";
import { userEvent } from "storybook/test";
import { StackDetailPage } from "../../pages/StackDetailPage";
import type { StackDetailSection } from "../../routes";
import { PageHarness } from "../../mock/PageHarness";
import { normalizeText } from "./storyAssertions";

export function findActiveNavLink(root: ParentNode, text: string): HTMLAnchorElement | null {
  return (
    Array.from(
      root.querySelectorAll<HTMLAnchorElement>(".navItemActive, .mobileBottomNavItemActive"),
    ).find((link) => (link.textContent?.replace(/\s+/g, " ").trim() ?? "").includes(text)) ?? null
  );
}

export function drawerText(doc: Document): string {
  return normalizeText(doc.querySelector(".settingsDrawerContent")?.textContent);
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export function chartFillsContainer(root: ParentNode): boolean {
  const svg = root.querySelector<SVGSVGElement>(".stackResourceChartSvg");
  const wrap = root.querySelector<HTMLElement>(".stackResourceChart");
  if (!svg || !wrap) return false;
  const svgRect = svg.getBoundingClientRect();
  const wrapRect = wrap.getBoundingClientRect();
  const viewBox = svg.viewBox.baseVal;
  return (
    Math.abs(svgRect.width - wrapRect.width) <= 1 &&
    Math.abs(viewBox.width - svgRect.width) <= 1 &&
    Math.abs(viewBox.height - svgRect.height) <= 1
  );
}

export function tabsStaySingleLine(root: ParentNode): boolean {
  const tabs = Array.from(root.querySelectorAll<HTMLElement>("[data-stack-detail-tab]"));
  if (!tabs.length) return false;
  const top = Math.round(tabs[0]!.getBoundingClientRect().top);
  return tabs.every((tab) => Math.abs(tab.getBoundingClientRect().top - top) <= 1);
}

export function pageHasNoHorizontalOverflow(doc: Document): boolean {
  return doc.documentElement.scrollWidth <= doc.documentElement.clientWidth + 1;
}

export function isVisuallyHidden(element: HTMLElement | null): boolean {
  if (!element) return false;
  const style = getComputedStyle(element);
  return (
    style.position === "absolute" &&
    style.width === "1px" &&
    style.height === "1px" &&
    style.overflow === "hidden"
  );
}

export function findStackTab(root: ParentNode, section: StackDetailSection): HTMLButtonElement | null {
  return root.querySelector<HTMLButtonElement>(`[data-stack-detail-tab="${section}"]`);
}

export async function activateStackTab(root: ParentNode, section: StackDetailSection): Promise<void> {
  const tab = findStackTab(root, section);
  if (tab) await userEvent.click(tab);
}

export function render(
  stackId: string,
  section: StackDetailSection = "services",
): StoryObj<typeof StackDetailPage>["render"] {
  return () => (
    <PageHarness route={{ name: "stack", stackId, section }}>
      {({ route, onTopActions, onLastScanHint }) => (
        <StackDetailPage
          stackId={stackId}
          section={route.name === "stack" ? (route.section ?? section) : section}
          onLastScanHint={onLastScanHint}
          onTopActions={onTopActions}
        />
      )}
    </PageHarness>
  );
}
