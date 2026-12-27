import { useEffect, useState } from "react";
import type { StoryObj } from "@storybook/react";
import { userEvent } from "storybook/test";
import { StackDetailPage } from "../../pages/StackDetailPage";
import type { StackDetailSection } from "../../routes";
import { PageHarness } from "../../mock/PageHarness";
import { buildDashboardDemo } from "../../mock/dockrevMockApi/fixturesBase";
import { buildReadonlySnapshotKey, deleteReadonlySnapshot, writeReadonlySnapshot } from "../../readonlySnapshotCache";
import { aggregateStackSamples } from "../../pages/stackResourceMonitorHelpers";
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
  if (tabs.length !== 3) return false;
  const rects = tabs.map((tab) => tab.getBoundingClientRect());
  if (rects.some((rect) => rect.width <= 0 || rect.height <= 0)) return false;
  const top = rects[0]!.top;
  return rects.every((rect) => Math.abs(rect.top - top) <= 1);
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

export function OfflineSnapshotHarness(props: {
  section: StackDetailSection;
  legacyVersion?: boolean;
}) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let cancelled = false;
    const snapshotKey = buildReadonlySnapshotKey("stack-detail", "stack-prod");
    void (async () => {
      const fixture = buildDashboardDemo();
      const stack = fixture.stackById["stack-prod"];
      const settings = fixture.stackSettingsById["stack-prod"] ?? {
        autoUpdatePolicy: { mode: "override", enabled: true, rules: [] },
      };
      if (!stack) {
        setReady(true);
        return;
      }
      const now = Date.now();
      const services = stack.services
        .filter((service) => !service.archived)
        .map((service, serviceIndex) => ({
          serviceId: service.id,
          serviceName: service.name,
          samples: [0, 1, 2, 3].map((step) => ({
            sampledAt: new Date(now - (3 - step) * 60_000).toISOString(),
            cpuPercent: 8 + serviceIndex * 4 + step,
            memUsedBytes: (120 + serviceIndex * 30 + step * 4) * 1024 * 1024,
            memLimitBytes: 512 * 1024 * 1024,
            netRxBytes: (step + 1) * 1_000_000 + serviceIndex * 100_000,
            netTxBytes: (step + 1) * 600_000 + serviceIndex * 80_000,
            blockReadBytes: (step + 1) * 300_000,
            blockWriteBytes: (step + 1) * 200_000,
            pids: 4 + serviceIndex + step,
            containerCount: 1,
          })),
        }));
      await writeReadonlySnapshot(
        snapshotKey,
        {
          version: props.legacyVersion ? 2 : 3,
          readiness: { stack: true, jobs: true, settings: true },
          committedQueryKey: "stack-prod",
          stack,
          jobs: fixture.jobs,
          settings,
          monitoring: {
            fetchedAt: new Date(now).toISOString(),
            windowKey: "1h",
            samples: aggregateStackSamples(services),
            services,
            monitorDisabled: false,
            staleAfterSeconds: 60,
          },
        },
        { staleAfterMs: 60_000, fetchedAt: now },
      );
      if (!cancelled) setReady(true);
    })();
    return () => {
      cancelled = true;
      void deleteReadonlySnapshot(snapshotKey);
    };
  }, [props.legacyVersion]);
  if (!ready) return <div data-offline-snapshot-loading="true" />;
  return (
    <PageHarness route={{ name: "stack", stackId: "stack-prod", section: props.section }}>
      {({ route, onTopActions, onLastScanHint }) => (
        <StackDetailPage
          stackId="stack-prod"
          section={route.name === "stack" ? (route.section ?? props.section) : props.section}
          onLastScanHint={onLastScanHint}
          onTopActions={onTopActions}
        />
      )}
    </PageHarness>
  );
}
