import { useEffect, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";
import { fireEvent, userEvent, within } from "storybook/test";
import { StackDetailPage } from "../../pages/StackDetailPage";
import { currentRoutePathname, type StackDetailSection } from "../../routes";
import { PageHarness } from "../../mock/PageHarness";
import { withDockrevMockApi } from "../../mock/withDockrevMockApi";
import { buildDashboardDemo } from "../../mock/dockrevMockApi/fixturesBase";
import { buildReadonlySnapshotKey, deleteReadonlySnapshot, writeReadonlySnapshot } from "../../readonlySnapshotCache";
import { aggregateStackSamples } from "../../pages/stackResourceMonitorHelpers";
import { assertRecentUpdateClickNavigation } from "./recentUpdateStoryAssertions";
import { expectStory, findButton, findLink, normalizeText, waitForCondition } from "./storyAssertions";
import {
  activateStackTab,
  chartFillsContainer,
  drawerText,
  findActiveNavLink,
  findStackTab,
  isVisuallyHidden,
  pageHasNoHorizontalOverflow,
  render,
  sleep,
  tabsStaySingleLine,
} from "./stackDetailStoryHelpers";

const meta: Meta<typeof StackDetailPage> = {
  title: "Pages/StackDetailPage",
  component: StackDetailPage,
  decorators: [withDockrevMockApi],
  tags: ["autodocs"],
  parameters: { layout: "fullscreen" },
};

export default meta;
type Story = StoryObj<typeof StackDetailPage>;

function OfflineSnapshotHarness(props: { section: StackDetailSection; legacyVersion?: boolean }) {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    let cancelled = false
    const snapshotKey = buildReadonlySnapshotKey("stack-detail", "stack-prod")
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
      cancelled = true
      void deleteReadonlySnapshot(snapshotKey)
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

export const ServicesTab: Story = {
  parameters: { dockrevApiScenario: "dashboard-demo" },
  render: render("stack-prod"),
  play: async ({ canvasElement }) => {
    const doc = canvasElement.ownerDocument;
    await waitForCondition(() => normalizeText(canvasElement.textContent).includes("当前 Stack 内未归档服务"));
    expectStory(currentRoutePathname() === "/services/stack-prod", "default stack route should stay canonical");
    const tabs = Array.from(canvasElement.querySelectorAll<HTMLElement>("[data-stack-detail-tab]")).map((tab) =>
      normalizeText(tab.textContent),
    );
    expectStory(JSON.stringify(tabs) === JSON.stringify(["服务", "监控", "设置"]), "stack tabs should follow service, monitoring, settings order");
    expectStory(findStackTab(canvasElement, "services")?.getAttribute("data-state") === "active", "services tab should be active by default");
    expectStory(!canvasElement.querySelector(".detailHeroMetaGrid"), "duplicate stack meta cards should be removed");
    expectStory(normalizeText(canvasElement.textContent).includes("Stack 工作区"), "compact stack hero missing");
    expectStory(!canvasElement.querySelector(".detailHeroStatusPanel"), "stack hero should not render a nested status panel");
    expectStory(
      normalizeText(canvasElement.querySelector(".detailHeroDescription")?.textContent).includes("共 3 个服务，其中 3 项需要关注。"),
      "stack hero should keep service and attention counts",
    );
    expectStory(!normalizeText(canvasElement.textContent).includes("自动更新结果"), "auto update policy card should live in settings tab");
    expectStory(normalizeText(canvasElement.textContent).includes("最近更新记录"), "recent update records should stay under the service list");
    const rows = canvasElement.querySelectorAll<HTMLElement>(".stackServicesTable .stackServiceRow");
    expectStory(rows.length === 3, "stack service list should render every unarchived service");
    const rowLinks = canvasElement.querySelectorAll<HTMLAnchorElement>(".stackServiceRowLink");
    expectStory(rowLinks.length === 3, "every service row should expose one navigation link");
    expectStory(
      normalizeText(canvasElement.querySelector(".stackServicesHeader")?.textContent).includes("候选更新版本"),
      "service list should expose candidate update version column",
    );
    await waitForCondition(() => (globalThis.__DOCKREV_MOCK_DEBUG__?.stackResourceUsageHistoryCalls ?? 0) > 0);
    await waitForCondition(() => (globalThis.__DOCKREV_MOCK_DEBUG__?.stackResourceUsageEventSourceCalls ?? 0) === 1);
    await waitForCondition(() => {
      const cpu = canvasElement.querySelector('[data-stack-service-cpu="svc-prod-api"]');
      return Boolean(cpu) && normalizeText(cpu?.textContent) !== "--";
    });
    expectStory(Boolean(canvasElement.querySelector('[data-stack-service-memory="svc-prod-api"]')?.textContent?.includes("MiB")), "service row should show memory usage");
    expectStory(findActiveNavLink(doc, "服务"), "stack detail route should keep the Services navigation item active");
    expectStory(Boolean(doc.querySelector(".detailRouteStackLinkActive")), "current stack should stay highlighted");

    await activateStackTab(canvasElement, "settings");
    await waitForCondition(() => currentRoutePathname() === "/services/stack-prod/settings");
    await waitForCondition(() => normalizeText(canvasElement.textContent).includes("自动更新结果"));
    expectStory(findStackTab(canvasElement, "settings")?.getAttribute("data-state") === "active", "settings tab active state missing");
    await waitForCondition(
      () =>
        (globalThis.__DOCKREV_MOCK_DEBUG__?.stackResourceUsageEventSourceCalls ?? 0) -
          (globalThis.__DOCKREV_MOCK_DEBUG__?.stackResourceUsageEventSourceCloseCalls ?? 0) === 0,
    );
    window.history.back();
    await waitForCondition(() => currentRoutePathname() === "/services/stack-prod");
    await waitForCondition(
      () => findStackTab(canvasElement, "services")?.getAttribute("data-state") === "active",
    );
    window.history.forward();
    await waitForCondition(() => currentRoutePathname() === "/services/stack-prod/settings");
    await waitForCondition(
      () => findStackTab(canvasElement, "settings")?.getAttribute("data-state") === "active",
    );
  },
};

export const ServicesNoUpdate: Story = {
  parameters: { dockrevApiScenario: "no-candidates" },
  render: render("stack-1"),
  play: async ({ canvasElement }) => {
    await waitForCondition(() => normalizeText(canvasElement.textContent).includes("无更新"));
    const serviceCardText = normalizeText(canvasElement.querySelector(".stackServicesCard")?.textContent);
    expectStory(serviceCardText.includes("无更新"), "service list should use the shared no-update status label");
    expectStory(!serviceCardText.includes("无候选"), "service list should not use the old no-candidate wording");
  },
};

export const ServicesStale: Story = {
  parameters: { dockrevApiScenario: "stack-detail-resource-monitor-stale" },
  render: render("stack-prod"),
  play: async ({ canvasElement }) => {
    await waitForCondition(() => normalizeText(canvasElement.textContent).includes("样本已过期"));
    const cpu = canvasElement.querySelector('[data-stack-service-cpu="svc-prod-api"]');
    const memory = canvasElement.querySelector('[data-stack-service-memory="svc-prod-api"]');
    expectStory(Boolean(cpu) && normalizeText(cpu?.textContent) === "--", "stale service CPU should not be shown as current");
    expectStory(Boolean(memory) && normalizeText(memory?.textContent) === "--", "stale service memory should not be shown as current");
  },
};

export const ServicesPerServiceUnavailable: Story = {
  parameters: { dockrevApiScenario: "stack-detail-resource-monitor-mixed-stale" },
  render: render("stack-prod"),
  play: async ({ canvasElement }) => {
    await waitForCondition(() => {
      const cpu = canvasElement.querySelector('[data-stack-service-cpu="svc-prod-api"]');
      return Boolean(cpu) && normalizeText(cpu?.textContent) !== "--";
    });
    const staleCpu = canvasElement.querySelector('[data-stack-service-cpu="svc-prod-worker"]');
    const staleMemory = canvasElement.querySelector('[data-stack-service-memory="svc-prod-worker"]');
    expectStory(
      Boolean(staleCpu) && normalizeText(staleCpu?.textContent) === "--",
      "a stale service sample should not be shown as current while other services are fresh",
    );
    expectStory(
      Boolean(staleMemory) && normalizeText(staleMemory?.textContent) === "--",
      "a service without a current sample should not show memory as current",
    );
    await waitForCondition(() =>
      normalizeText(canvasElement.textContent).includes("部分服务暂无样本"),
    );
    expectStory(
      normalizeText(canvasElement.textContent).includes("部分服务暂无样本"),
      "mixed unavailable services should explain the missing sample in the footer",
    );
  },
};

export const ServicesArchivedExcluded: Story = {
  parameters: { dockrevApiScenario: "archived-stack-detail-navigation" },
  render: render("stack-lab"),
  play: async ({ canvasElement }) => {
    await waitForCondition(() => normalizeText(canvasElement.textContent).includes("当前 Stack 内未归档服务"));
    const rows = canvasElement.querySelectorAll<HTMLElement>(".stackServicesTable .stackServiceRow");
    expectStory(rows.length === 1, "archived service should be excluded from the stack service list");
    const serviceCardText = normalizeText(canvasElement.querySelector(".stackServicesCard")?.textContent);
    expectStory(serviceCardText.includes("miniflux"), "unarchived service should remain visible");
    expectStory(!serviceCardText.includes("vaultwarden"), "archived service should not render in the list");
    await waitForCondition(
      () => (globalThis.__DOCKREV_MOCK_DEBUG__?.stackResourceUsageHistoryCalls ?? 0) > 0,
    );
    await waitForCondition(
      () =>
        canvasElement.querySelector('[data-stack-resource-history-loaded="true"]') != null &&
        canvasElement.querySelector('[data-stack-resource-stream-eligible="false"]') != null,
    );
    expectStory(
      Number(globalThis.__DOCKREV_MOCK_DEBUG__?.stackResourceUsageEventSourceCalls ?? 0) === 0,
      "archived stack should not open a live stack resource stream",
    );
  },
};

export const ServiceRowNavigation: Story = {
  parameters: { dockrevApiScenario: "dashboard-demo" },
  render: render("stack-prod"),
  play: async ({ canvasElement }) => {
    await waitForCondition(() => canvasElement.querySelectorAll(".stackServiceRowLink").length === 3);
    const rowLink = canvasElement.querySelector<HTMLAnchorElement>('.stackServiceRowLink[href*="/svc-prod-api"]');
    expectStory(rowLink, "service row link missing");
    rowLink.focus();
    expectStory(
      canvasElement.ownerDocument.activeElement === rowLink,
      "service row link should be keyboard focusable",
    );
    await userEvent.keyboard("{Enter}");
    await waitForCondition(() => currentRoutePathname() === "/services/stack-prod/svc-prod-api");
  },
};

export const RecentUpdateNavigation: Story = {
  parameters: { dockrevApiScenario: "dashboard-demo" },
  render: render("stack-prod"),
  play: async ({ canvasElement }) => {
    await waitForCondition(() => normalizeText(canvasElement.textContent).includes("最近更新记录"));
    await assertRecentUpdateClickNavigation({
      canvasElement,
      jobIndex: 0,
      waitForCondition,
    });
  },
};

export const RecentUpdateNavigationEvidence: Story = {
  globals: { viewport: { value: "dockrevEvidenceDesktop", isRotated: false } },
  parameters: { dockrevApiScenario: "dashboard-demo" },
  render: render("stack-prod"),
};

export const MonitoringTab: Story = {
  parameters: { dockrevApiScenario: "dashboard-demo" },
  render: render("stack-prod", "monitoring"),
  play: async ({ canvasElement }) => {
    await waitForCondition(() => normalizeText(canvasElement.textContent).includes("资源监控"));
    await waitForCondition(() => Boolean(canvasElement.querySelector(".stackResourceChartSvg")));
    await waitForCondition(() => chartFillsContainer(canvasElement));
    expectStory(
      canvasElement.querySelector(".stackResourceCard")?.getAttribute("data-resource-window") === "1h",
      "monitoring tab should default to the 1h window",
    );
    await waitForCondition(() => (globalThis.__DOCKREV_MOCK_DEBUG__?.stackResourceUsageHistoryCalls ?? 0) > 0);
    await waitForCondition(() => (globalThis.__DOCKREV_MOCK_DEBUG__?.stackResourceUsageEventSourceCalls ?? 0) === 1);
    expectStory(currentRoutePathname() === "/services/stack-prod/monitoring", "monitoring route should be direct-linkable");
    expectStory(findStackTab(canvasElement, "monitoring")?.getAttribute("data-state") === "active", "monitoring tab should be active");
    const statText = normalizeText(canvasElement.textContent);
    for (const label of ["CPU", "内存", "网络速率", "磁盘 I/O", "PIDs"]) {
      expectStory(statText.includes(label), `stack monitoring summary missing ${label}`);
    }
    expectStory(statText.includes("有数据 3 · 无数据 0"), "stack monitoring should report service data counts");
    const legendButtons = canvasElement.querySelectorAll<HTMLButtonElement>(".stackResourceLegendItem");
    expectStory(legendButtons.length === 3, "stack chart legend should list every service");
    expectStory(canvasElement.querySelectorAll("[data-stack-resource-series]").length === 3, "stacked chart should render one series per service");
    expectStory(canvasElement.querySelectorAll(".stackResourceArea").length > 0, "stacked chart should render stacked areas");
    const cpuLinePath = canvasElement.querySelector<SVGPathElement>(".stackResourceAreaLine")?.getAttribute("d") ?? "";
    expectStory(
      cpuLinePath.includes(" H ") && cpuLinePath.includes(" V ") && cpuLinePath.includes(" Q ") && !cpuLinePath.includes(" C "),
      "CPU stack chart should keep sampled plateaus with subtly rounded step corners",
    );

    const pidsTab = Array.from(canvasElement.querySelectorAll<HTMLButtonElement>(".svcResourceTab")).find(
      (button) => normalizeText(button.textContent) === "PIDs",
    );
    expectStory(pidsTab, "PIDs metric tab missing");
    await userEvent.click(pidsTab);
    await waitForCondition(
      () => canvasElement.querySelector(".stackResourceChart")?.getAttribute("data-stack-resource-chart") === "pids",
    );
    const pidsLinePath = canvasElement.querySelector<SVGPathElement>(".stackResourceAreaLine")?.getAttribute("d") ?? "";
    expectStory(
      pidsLinePath.includes(" H ") && pidsLinePath.includes(" V ") && !pidsLinePath.includes(" Q ") && !pidsLinePath.includes(" C "),
      "PIDs stack chart should keep strict right-angle steps",
    );

    const pidsLegendButtons = Array.from(
      canvasElement.querySelectorAll<HTMLButtonElement>(".stackResourceLegendItem"),
    );
    for (const button of pidsLegendButtons) button.click();
    await waitForCondition(() =>
      normalizeText(canvasElement.querySelector(".svcResourceChartEmpty")?.textContent).includes(
        "已隐藏全部服务",
      ),
    );
    for (const button of Array.from(
      canvasElement.querySelectorAll<HTMLButtonElement>(".stackResourceLegendItem"),
    )) {
      button.click();
    }
    await waitForCondition(
      () => canvasElement.querySelectorAll("[data-stack-resource-series]").length === 3,
    );

    const networkTab = Array.from(canvasElement.querySelectorAll<HTMLButtonElement>(".svcResourceTab")).find(
      (button) => normalizeText(button.textContent) === "网络",
    );
    expectStory(networkTab, "network metric tab missing");
    await userEvent.click(networkTab);
    await waitForCondition(() => Boolean(canvasElement.querySelector(".stackResourceZeroLine")));
    expectStory(Boolean(canvasElement.querySelector(".stackResourceAreaNegative")), "network chart should render negative half-axis stacked areas");
    const networkLinePath = canvasElement.querySelector<SVGPathElement>(".stackResourceAreaLine")?.getAttribute("d") ?? "";
    expectStory(
      networkLinePath.includes(" H ") && networkLinePath.includes(" V ") && networkLinePath.includes(" Q ") && !networkLinePath.includes(" C "),
      "network stack chart should keep sampled plateaus with subtly rounded step corners",
    );
    const hoverSurface = canvasElement.querySelector<SVGRectElement>(".svcResourceHoverSurface");
    expectStory(hoverSurface, "stack chart should expose a hover surface");
    const bounds = hoverSurface!.getBoundingClientRect();
    fireEvent.pointerMove(hoverSurface!, {
      clientX: bounds.left + bounds.width * 0.5,
      clientY: bounds.top + bounds.height * 0.5,
    });
    await waitForCondition(() => Boolean(canvasElement.querySelector('[role="tooltip"][data-hover-kind="sample"]')));
    const tooltipText = normalizeText(canvasElement.querySelector('[role="tooltip"][data-hover-kind="sample"]')?.textContent);
    expectStory(tooltipText.includes("Stack 总量") && tooltipText.includes("api"), "stack chart tooltip should show totals and per-service rows");

    legendButtons[0]?.click();
    await waitForCondition(() => canvasElement.querySelectorAll("[data-stack-resource-series]").length === 2);
    expectStory(
      canvasElement.querySelector<HTMLButtonElement>(".stackResourceLegendItem")?.getAttribute("aria-pressed") === "false",
      "legend toggle should hide a service",
    );
    canvasElement.querySelector<HTMLButtonElement>(".stackResourceLegendItem")?.click();
    await waitForCondition(() => canvasElement.querySelectorAll("[data-stack-resource-series]").length === 3);

    const window7d = Array.from(canvasElement.querySelectorAll<HTMLButtonElement>(".svcResourceWindowBtn")).find(
      (button) => normalizeText(button.textContent) === "7d",
    );
    expectStory(window7d, "7d window option missing");
    await userEvent.click(window7d);
    await waitForCondition(
      () => canvasElement.querySelector(".stackResourceCard")?.getAttribute("data-resource-window") === "7d",
    );
    await waitForCondition(() => (globalThis.__DOCKREV_MOCK_DEBUG__?.stackResourceUsageHistoryCalls ?? 0) >= 3);
    await waitForCondition(
      () => (globalThis.__DOCKREV_MOCK_DEBUG__?.stackResourceUsageWindowCalls["7d"] ?? 0) > 0,
    );

    await activateStackTab(canvasElement, "settings");
    await waitForCondition(() => currentRoutePathname() === "/services/stack-prod/settings");
    await waitForCondition(
      () =>
        (globalThis.__DOCKREV_MOCK_DEBUG__?.stackResourceUsageEventSourceCalls ?? 0) -
          (globalThis.__DOCKREV_MOCK_DEBUG__?.stackResourceUsageEventSourceCloseCalls ?? 0) === 0,
    );
    const beforeReenter = globalThis.__DOCKREV_MOCK_DEBUG__?.stackResourceUsageEventSourceCalls ?? 0;
    await activateStackTab(canvasElement, "monitoring");
    await waitForCondition(() => currentRoutePathname() === "/services/stack-prod/monitoring");
    await waitForCondition(
      () => canvasElement.querySelector(".stackResourceCard")?.getAttribute("data-resource-window") === "7d",
    );
    await waitForCondition(() => (globalThis.__DOCKREV_MOCK_DEBUG__?.stackResourceUsageEventSourceCalls ?? 0) > beforeReenter);
  },
};

export const MonitoringEvidence: Story = {
  globals: { viewport: { value: "dockrevEvidenceDesktop", isRotated: false } },
  parameters: { dockrevApiScenario: "dashboard-demo" },
  render: render("stack-prod", "monitoring"),
  play: async ({ canvasElement }) => {
    await waitForCondition(() => Boolean(canvasElement.querySelector(".stackResourceChartSvg")));
    const networkTab = Array.from(canvasElement.querySelectorAll<HTMLButtonElement>(".svcResourceTab")).find(
      (button) => normalizeText(button.textContent) === "网络",
    );
    expectStory(networkTab, "network metric tab missing for monitoring evidence");
    await userEvent.click(networkTab);
    await waitForCondition(
      () =>
        Boolean(canvasElement.querySelector(".stackResourceZeroLine")) &&
        Boolean(canvasElement.querySelector(".stackResourceAreaNegative")),
    );
  },
};

export const MonitoringVisibilityLifecycle: Story = {
  parameters: { dockrevApiScenario: "dashboard-demo" },
  render: render("stack-prod", "monitoring"),
  play: async ({ canvasElement }) => {
    const doc = canvasElement.ownerDocument;
    const originalDescriptor = Object.getOwnPropertyDescriptor(doc, "visibilityState");
    const setVisibility = (value: "hidden" | "visible") => {
      Object.defineProperty(doc, "visibilityState", { configurable: true, get: () => value });
      doc.dispatchEvent(new Event("visibilitychange"));
    };
    try {
      await waitForCondition(() => (globalThis.__DOCKREV_MOCK_DEBUG__?.stackResourceUsageHistoryCalls ?? 0) > 0);
      await waitForCondition(() => (globalThis.__DOCKREV_MOCK_DEBUG__?.stackResourceUsageEventSourceCalls ?? 0) === 1);
      const beforeHidden = globalThis.__DOCKREV_MOCK_DEBUG__?.stackResourceUsageEventSourceCalls ?? 0;
      setVisibility("hidden");
      await waitForCondition(
        () =>
          (globalThis.__DOCKREV_MOCK_DEBUG__?.stackResourceUsageEventSourceCalls ?? 0) -
            (globalThis.__DOCKREV_MOCK_DEBUG__?.stackResourceUsageEventSourceCloseCalls ?? 0) === 0,
      );
      setVisibility("visible");
      await waitForCondition(
        () => (globalThis.__DOCKREV_MOCK_DEBUG__?.stackResourceUsageEventSourceCalls ?? 0) > beforeHidden,
      );
      expectStory(
        Number(globalThis.__DOCKREV_MOCK_DEBUG__?.stackResourceUsageEventSourceCalls ?? 0) -
          Number(globalThis.__DOCKREV_MOCK_DEBUG__?.stackResourceUsageEventSourceCloseCalls ?? 0) === 1,
        "returning to the foreground should restore exactly one stack resource stream",
      );
    } finally {
      if (originalDescriptor) Object.defineProperty(doc, "visibilityState", originalDescriptor);
      else Reflect.deleteProperty(doc, "visibilityState");
      doc.dispatchEvent(new Event("visibilitychange"));
    }
  },
};

export const MonitoringDisabled: Story = {
  parameters: { dockrevApiScenario: "stack-detail-resource-monitor-disabled" },
  render: render("stack-prod", "monitoring"),
  play: async ({ canvasElement }) => {
    await waitForCondition(() => normalizeText(canvasElement.textContent).includes("资源监控已关闭"));
    expectStory(
      Number(globalThis.__DOCKREV_MOCK_DEBUG__?.stackResourceUsageEventSourceCalls ?? 0) === 0,
      "disabled stack monitor should not open SSE",
    );
    await activateStackTab(canvasElement, "services");
    await waitForCondition(() => currentRoutePathname() === "/services/stack-prod");
    await waitForCondition(() => Boolean(canvasElement.querySelector('[data-stack-service-cpu="svc-prod-api"]')));
    const cpu = canvasElement.querySelector('[data-stack-service-cpu="svc-prod-api"]');
    const memory = canvasElement.querySelector('[data-stack-service-memory="svc-prod-api"]');
    expectStory(Boolean(cpu) && normalizeText(cpu?.textContent) === "--", "disabled monitor should show -- for service CPU");
    expectStory(Boolean(memory) && normalizeText(memory?.textContent) === "--", "disabled monitor should show -- for service memory");
    await activateStackTab(canvasElement, "monitoring");
    await waitForCondition(() => currentRoutePathname() === "/services/stack-prod/monitoring");
    await waitForCondition(() => normalizeText(canvasElement.textContent).includes("资源监控已关闭"));
    const link = findLink(canvasElement, "前往系统设置");
    expectStory(link, "disabled monitor should offer a system settings entry");
    link.click();
    await waitForCondition(() => currentRoutePathname() === "/settings/monitoring");
  },
};

export const MonitoringEmpty: Story = {
  parameters: { dockrevApiScenario: "stack-detail-resource-monitor-empty" },
  render: render("stack-prod", "monitoring"),
  play: async ({ canvasElement }) => {
    await waitForCondition(() => normalizeText(canvasElement.textContent).includes("当前窗口暂无可展示的 Stack 监控数据"));
    await waitForCondition(() => (globalThis.__DOCKREV_MOCK_DEBUG__?.stackResourceUsageHistoryCalls ?? 0) > 0);
    await waitForCondition(() => (globalThis.__DOCKREV_MOCK_DEBUG__?.stackResourceUsageEventSourceCalls ?? 0) > 0);
    expectStory(normalizeText(canvasElement.textContent).includes("有数据 0 · 无数据 3"), "empty stack monitor should report no-data services");
    expectStory(Boolean(canvasElement.querySelector(".svcResourceChartEmpty")), "empty stack monitor should render an empty chart state");
  },
};

export const MonitoringStale: Story = {
  parameters: { dockrevApiScenario: "stack-detail-resource-monitor-stale" },
  render: render("stack-prod", "monitoring"),
  play: async ({ canvasElement }) => {
    await waitForCondition(() => normalizeText(canvasElement.textContent).includes("样本过期"));
    await waitForCondition(() => (globalThis.__DOCKREV_MOCK_DEBUG__?.stackResourceUsageEventSourceCalls ?? 0) > 0);
    const statValues = Array.from(canvasElement.querySelectorAll(".svcResourceStatValue")).map((node) => normalizeText(node.textContent));
    expectStory(statValues.length === 5 && statValues.every((value) => !/\d/.test(value)), "stale summary values should not be shown as current");
  },
};

export const MonitoringMixedUnavailable: Story = {
  parameters: { dockrevApiScenario: "stack-detail-resource-monitor-mixed-stale" },
  render: render("stack-prod", "monitoring"),
  play: async ({ canvasElement }) => {
    await waitForCondition(() => normalizeText(canvasElement.textContent).includes("有数据 2 · 无数据 1"));
    const statValues = Array.from(canvasElement.querySelectorAll(".svcResourceStatValue")).map((node) =>
      normalizeText(node.textContent),
    );
    expectStory(statValues.some((value) => value !== "--"), "fresh services should keep current summary values");
    const workerLegend = Array.from(canvasElement.querySelectorAll<HTMLButtonElement>(".stackResourceLegendItem")).find(
      (button) => normalizeText(button.textContent).includes("worker"),
    );
    expectStory(Boolean(workerLegend), "unavailable service should remain in the legend");
    expectStory(
      normalizeText(workerLegend?.querySelector(".svcResourceLegendValue")?.textContent) === "--",
      "unavailable service legend value should not be shown as current",
    );
  },
};

export const MonitoringMissingService: Story = {
  parameters: { dockrevApiScenario: "stack-detail-resource-monitor-missing-service" },
  render: render("stack-prod", "monitoring"),
  play: async ({ canvasElement }) => {
    await waitForCondition(() => normalizeText(canvasElement.textContent).includes("有数据 2 · 无数据 1"));
    expectStory(canvasElement.querySelectorAll("[data-stack-resource-series]").length === 2, "chart should omit service without samples");
  },
};

export const MonitoringGap: Story = {
  parameters: { dockrevApiScenario: "stack-detail-resource-monitor-gap" },
  render: render("stack-prod", "monitoring"),
  play: async ({ canvasElement }) => {
    await waitForCondition(() => Boolean(canvasElement.querySelector(".svcResourceGapWarning")));
    const warning = canvasElement.querySelector<SVGRectElement>(".svcResourceGapWarning");
    expectStory(
      warning?.getAttribute("data-gap-kind") === "unavailable" &&
        warning?.getAttribute("data-missing-samples") === "3" &&
        Number(warning?.getAttribute("width")) > 0,
      "gap warning should match the seeded three-sample history gap",
    );
  },
};

export const MonitoringStreamError: Story = {
  parameters: { dockrevApiScenario: "stack-detail-resource-monitor-stream-error" },
  render: render("stack-prod", "monitoring"),
  play: async ({ canvasElement }) => {
    await waitForCondition(() => normalizeText(canvasElement.textContent).includes("runtime_stats_unavailable"));
    await waitForCondition(() => normalizeText(canvasElement.textContent).includes("有数据 0 · 无数据 3"));
  },
};

export const SettingsPolicyEnabled: Story = {
  parameters: { dockrevApiScenario: "dashboard-demo" },
  render: render("stack-prod", "settings"),
  play: async ({ canvasElement }) => {
    const doc = canvasElement.ownerDocument;
    await waitForCondition(() => normalizeText(canvasElement.textContent).includes("自动更新结果"));
    expectStory(currentRoutePathname() === "/services/stack-prod/settings", "settings route should be direct-linkable");
    expectStory(findStackTab(canvasElement, "settings")?.getAttribute("data-state") === "active", "settings tab should be active");
    expectStory(!canvasElement.querySelector(".detailHeroMetaGrid"), "stack meta cards should not duplicate in the shared hero");
    const text = normalizeText(canvasElement.textContent);
    for (const expected of ["Stable semver", "延迟 1h", "落后 2 个匹配版本", "等待版本证据", "Stack ID", "Compose 文件", "/srv/app/.env"]) {
      expectStory(text.includes(expected), `settings tab missing ${expected}`);
    }
    expectStory(text.includes("归档 Stack"), "settings tab should offer archive action");

    const settingsTrigger = canvasElement.querySelector<HTMLButtonElement>(".autoPolicyResultCard .autoPolicyResultActions button");
    expectStory(settingsTrigger, "stack settings drawer trigger missing");
    settingsTrigger.click();
    await waitForCondition(() => drawerText(doc).includes("自动更新策略"));
    const drawerInputs = Array.from(
      doc.querySelectorAll<HTMLInputElement>(".settingsDrawerContent input"),
    );
    expectStory(
      drawerInputs.some((input) => input.value.includes("Stable semver")),
      "stack policy editor missing in drawer",
    );
    expectStory(!drawerText(doc).includes("更新前备份 / 回滚"), "stack auto policy drawer must stay independent");
    await userEvent.keyboard("{Escape}");
    await waitForCondition(() => !doc.querySelector(".settingsDrawerContent"));

    const archiveButton = findButton(canvasElement, "归档 Stack");
    expectStory(archiveButton, "archive stack button missing");
    await userEvent.click(archiveButton!);
    const dialog = () => doc.querySelector('[role="alertdialog"]');
    await waitForCondition(() => normalizeText(dialog()?.textContent).includes("确认归档 Stack prod？"));
    const confirmArchiveButton = Array.from(dialog()?.querySelectorAll<HTMLButtonElement>("button") ?? []).find(
      (button) => normalizeText(button.textContent) === "归档",
    );
    expectStory(confirmArchiveButton, "archive confirmation button missing");
    await userEvent.click(confirmArchiveButton!);
    await waitForCondition(() => Boolean(findButton(canvasElement, "恢复归档")));
    expectStory(
      normalizeText(canvasElement.textContent).includes("归档期间不参与自动更新"),
      "archived settings should show the archived notice",
    );
    const restoreButton = findButton(canvasElement, "恢复归档");
    expectStory(restoreButton, "restore button should appear after archiving");
    await userEvent.click(restoreButton!);
    await waitForCondition(() => normalizeText(dialog()?.textContent).includes("确认恢复归档 Stack prod？"));
    const confirmRestoreButton = Array.from(dialog()?.querySelectorAll<HTMLButtonElement>("button") ?? []).find(
      (button) => normalizeText(button.textContent) === "恢复归档",
    );
    expectStory(confirmRestoreButton, "restore confirmation button missing");
    await userEvent.click(confirmRestoreButton!);
    await waitForCondition(() => Boolean(findButton(canvasElement, "归档 Stack")));
  },
};

export const SettingsEvidence: Story = {
  globals: { viewport: { value: "dockrevEvidenceDesktop", isRotated: false } },
  parameters: { dockrevApiScenario: "dashboard-demo" },
  render: render("stack-prod", "settings"),
};

export const SettingsPolicyDisabled: Story = {
  parameters: { dockrevApiScenario: "dashboard-demo" },
  render: render("stack-infra", "settings"),
  play: async ({ canvasElement }) => {
    await waitForCondition(() => normalizeText(canvasElement.textContent).includes("自动更新结果"));
    expectStory(normalizeText(canvasElement.textContent).includes("未启用"), "disabled stack policy state missing");
  },
};

export const SettingsPolicySave: Story = {
  parameters: { dockrevApiScenario: "dashboard-demo" },
  render: render("stack-prod", "settings"),
  play: async ({ canvasElement }) => {
    const doc = canvasElement.ownerDocument;
    await waitForCondition(() => normalizeText(canvasElement.textContent).includes("自动更新结果"));
    const settingsTrigger = canvasElement.querySelector<HTMLButtonElement>(".autoPolicyResultCard .autoPolicyResultActions button");
    expectStory(settingsTrigger, "stack settings drawer trigger missing");
    settingsTrigger.click();
    await waitForCondition(() => drawerText(doc).includes("自动更新策略"));
    const beforeSave = globalThis.__DOCKREV_MOCK_DEBUG__?.stackDetailCalls ?? 0;
    const beforePut = globalThis.__DOCKREV_MOCK_DEBUG__?.stackSettingsPutCalls ?? 0;
    const saveButton = findButton(doc.body, "保存策略");
    expectStory(saveButton, "stack policy save button missing");
    await userEvent.click(saveButton);
    await waitForCondition(() => (globalThis.__DOCKREV_MOCK_DEBUG__?.stackDetailCalls ?? 0) > beforeSave);
    await waitForCondition(
      () => (globalThis.__DOCKREV_MOCK_DEBUG__?.stackSettingsPutCalls ?? 0) > beforePut,
    );
    const lastPut = globalThis.__DOCKREV_MOCK_DEBUG__?.lastStackSettingsPut;
    expectStory(lastPut?.stackId === "stack-prod", "stack policy save should target the current stack");
    expectStory(
      (lastPut?.settings as { autoUpdatePolicy?: { mode?: string; enabled?: boolean } } | null)?.autoUpdatePolicy
        ?.mode === "override",
      "stack policy save should persist the override policy",
    );
    expectStory(drawerText(doc).includes("保存策略"), "stack policy drawer should remain available after save");
  },
};

export const SettingsArchivedStack: Story = {
  parameters: { dockrevApiScenario: "archived-stack-detail-navigation" },
  render: render("stack-lab", "settings"),
  play: async ({ canvasElement }) => {
    await waitForCondition(() => normalizeText(canvasElement.textContent).includes("归档期间不参与自动更新，恢复后生效"));
    expectStory(Boolean(findButton(canvasElement, "恢复归档")), "archived stack settings should offer restore");
    expectStory(normalizeText(canvasElement.textContent).includes("自动更新结果"), "archived stack policy remains visible");
    const trigger = canvasElement.querySelector<HTMLButtonElement>(".autoPolicyResultCard .autoPolicyResultActions button");
    expectStory(Boolean(trigger) && !trigger!.disabled, "archived stack policy should remain editable");
    trigger?.click();
    const doc = canvasElement.ownerDocument;
    await waitForCondition(() => drawerText(doc).includes("自动更新策略"));
    const saveButton = findButton(doc.body, "保存策略");
    expectStory(Boolean(saveButton) && !saveButton!.disabled, "archived stack policy save should be enabled");
    await userEvent.keyboard("{Escape}");
    await waitForCondition(() => !doc.querySelector(".settingsDrawerContent"));
    const restoreButton = findButton(canvasElement, "恢复归档");
    expectStory(restoreButton, "restore button missing in archived story");
    await userEvent.click(restoreButton!);
    const dialog = () => doc.querySelector('[role="alertdialog"]');
    await waitForCondition(() => normalizeText(dialog()?.textContent).includes("确认恢复归档 Stack home-lab？"));
    const confirmRestoreButton = Array.from(dialog()?.querySelectorAll<HTMLButtonElement>("button") ?? []).find(
      (button) => normalizeText(button.textContent) === "恢复归档",
    );
    expectStory(confirmRestoreButton, "restore confirmation button missing");
    await userEvent.click(confirmRestoreButton!);
    await waitForCondition(() => Boolean(findButton(canvasElement, "归档 Stack")));
  },
};

export const SettingsMissingStack: Story = {
  parameters: { dockrevApiScenario: "missing-stack-record-workflow" },
  render: render("stack-missing-record", "settings"),
  play: async ({ canvasElement }) => {
    await waitForCondition(() => normalizeText(canvasElement.textContent).includes("Stack 记录缺失"));
    const deleteButton = findButton(canvasElement, "永久删除缺失记录");
    expectStory(deleteButton, "missing stack settings should offer permanent delete");
    deleteButton.click();
    const doc = canvasElement.ownerDocument;
    const body = within(doc.body);
    await waitForCondition(() => Boolean(body.queryByText("永久删除缺失记录：legacy-media")));
    await userEvent.click(body.getByRole("button", { name: "永久删除记录" }));
    await waitForCondition(() => currentRoutePathname() === "/services");
  },
};

export const MissingStackMonitoring: Story = {
  parameters: { dockrevApiScenario: "missing-stack-record-workflow" },
  render: render("stack-missing-record", "monitoring"),
  play: async ({ canvasElement }) => {
    await waitForCondition(() => normalizeText(canvasElement.textContent).includes("Stack 记录缺失，当前没有容器可监控。"));
    expectStory(
      Number(globalThis.__DOCKREV_MOCK_DEBUG__?.stackResourceUsageEventSourceCalls ?? 0) === 0,
      "missing stack should not open SSE",
    );
    expectStory(
      Number(globalThis.__DOCKREV_MOCK_DEBUG__?.stackResourceUsageHistoryCalls ?? 0) === 0,
      "missing stack should not fetch stack resource history",
    );
  },
};

export const MissingStackServices: Story = {
  parameters: { dockrevApiScenario: "missing-stack-record-workflow" },
  render: render("stack-missing-record", "services"),
  play: async ({ canvasElement }) => {
    await waitForCondition(() => normalizeText(canvasElement.textContent).includes("Stack 记录缺失，仅展示可识别的只读服务"));
    const rows = canvasElement.querySelectorAll<HTMLElement>(".stackServicesTable .stackServiceRow");
    expectStory(rows.length === 1, "missing stack services tab should list recorded services read-only");
    expectStory(
      canvasElement.querySelectorAll(".stackServiceRowLink").length === 0,
      "missing stack service rows should not expose navigation links",
    );
    expectStory(normalizeText(rows[0]?.textContent).includes("missing"), "missing stack service should expose a missing marker");
    const cpu = canvasElement.querySelector('[data-stack-service-cpu="svc-legacy-media"]');
    expectStory(Boolean(cpu) && normalizeText(cpu?.textContent) === "--", "missing stack service CPU should be --");
    expectStory(
      Number(globalThis.__DOCKREV_MOCK_DEBUG__?.stackResourceUsageEventSourceCalls ?? 0) === 0,
      "missing stack services tab should not open SSE",
    );
    expectStory(
      Number(globalThis.__DOCKREV_MOCK_DEBUG__?.stackResourceUsageHistoryCalls ?? 0) === 0,
      "missing stack services tab should not fetch resource history",
    );
  },
};

export const ArchivedStackMonitoring: Story = {
  parameters: { dockrevApiScenario: "archived-stack-detail-navigation" },
  render: render("stack-lab", "monitoring"),
  play: async ({ canvasElement }) => {
    await waitForCondition(() => normalizeText(canvasElement.textContent).includes("Stack 已归档，监控为只读展示"));
    expectStory(
      normalizeText(canvasElement.querySelector(".svcResourceStatusText")?.textContent).includes("已归档"),
      "archived stack monitoring should expose the archived status badge",
    );
    await waitForCondition(
      () =>
        (globalThis.__DOCKREV_MOCK_DEBUG__?.stackResourceUsageHistoryCalls ?? 0) > 0 &&
        Boolean(canvasElement.querySelector(".stackResourceChartSvg, .svcResourceChartEmpty")) &&
        canvasElement.querySelector('[data-stack-resource-history-loaded="true"]') != null &&
        canvasElement.querySelector('[data-stack-resource-stream-eligible="false"]') != null,
    );
    expectStory(
      Number(globalThis.__DOCKREV_MOCK_DEBUG__?.stackResourceUsageEventSourceCalls ?? 0) === 0,
      "archived stack monitoring should not open SSE",
    );
  },
};

export const OfflineServicesSnapshot: Story = {
  parameters: { dockrevApiScenario: "dashboard-demo", pwaStatus: { isOnline: false } },
  render: () => <OfflineSnapshotHarness section="services" />,
  play: async ({ canvasElement }) => {
    await waitForCondition(() => normalizeText(canvasElement.textContent).includes("当前离线，显示已缓存的 Stack 数据。"));
    expectStory(normalizeText(canvasElement.textContent).includes("当前 Stack 内未归档服务"), "offline services snapshot should render service list");
    const cpu = canvasElement.querySelector('[data-stack-service-cpu="svc-prod-api"]');
    const memory = canvasElement.querySelector('[data-stack-service-memory="svc-prod-api"]');
    expectStory(
      Boolean(cpu) && /\d/.test(normalizeText(cpu?.textContent)) && normalizeText(cpu?.textContent) !== "--",
      "offline services snapshot should render cached CPU values",
    );
    expectStory(
      Boolean(memory) && normalizeText(memory?.textContent).includes("MiB"),
      "offline services snapshot should render cached memory values",
    );
    expectStory(
      Number(globalThis.__DOCKREV_MOCK_DEBUG__?.stackResourceUsageEventSourceCalls ?? 0) === 0,
      "offline services snapshot should not open SSE",
    );
  },
};

export const OfflineMonitoringSnapshot: Story = {
  parameters: { dockrevApiScenario: "dashboard-demo", pwaStatus: { isOnline: false } },
  render: () => <OfflineSnapshotHarness section="monitoring" />,
  play: async ({ canvasElement }) => {
    await waitForCondition(() => normalizeText(canvasElement.textContent).includes("当前离线，显示已缓存的 Stack 数据。"));
    await waitForCondition(() => Boolean(canvasElement.querySelector(".stackResourceChartSvg")));
    expectStory(normalizeText(canvasElement.textContent).includes("离线缓存（只读）"), "offline monitoring snapshot should be read-only");
    const statValues = Array.from(canvasElement.querySelectorAll(".svcResourceStatValue")).map((node) =>
      normalizeText(node.textContent),
    );
    expectStory(
      statValues.length >= 2 && statValues[0]!.includes("%") && statValues[0] !== "--",
      "offline monitoring snapshot should render cached CPU value",
    );
    expectStory(
      statValues[1]!.includes("MiB"),
      "offline monitoring snapshot should render cached memory value",
    );
    const currentValue = normalizeText(canvasElement.querySelector(".svcResourceChartCurrentValue")?.textContent);
    expectStory(currentValue !== "--" && /\d/.test(currentValue), "offline monitoring snapshot should render cached chart value");
    const windowSwitch = canvasElement.querySelector(".svcResourceWindowSwitch");
    expectStory(
      Boolean(windowSwitch?.querySelector('[aria-disabled="true"]')) && !windowSwitch?.querySelector("button"),
      "offline monitoring window control should be read-only",
    );
    expectStory(
      Number(globalThis.__DOCKREV_MOCK_DEBUG__?.stackResourceUsageEventSourceCalls ?? 0) === 0,
      "offline monitoring snapshot should not open SSE",
    );
  },
};

export const OfflineSettingsSnapshot: Story = {
  parameters: { dockrevApiScenario: "dashboard-demo", pwaStatus: { isOnline: false } },
  render: () => <OfflineSnapshotHarness section="settings" />,
  play: async ({ canvasElement }) => {
    await waitForCondition(() => normalizeText(canvasElement.textContent).includes("当前离线，显示已缓存的 Stack 数据。"));
    expectStory(normalizeText(canvasElement.textContent).includes("自动更新结果"), "offline settings snapshot should render policy summary");
    const archiveButton = findButton(canvasElement, "归档 Stack");
    expectStory(Boolean(archiveButton?.disabled), "offline settings actions should be disabled");
    expectStory(
      Number(globalThis.__DOCKREV_MOCK_DEBUG__?.stackResourceUsageEventSourceCalls ?? 0) === 0,
      "offline settings snapshot should not open SSE",
    );
  },
};

export const OfflineLegacySnapshotIgnored: Story = {
  parameters: { dockrevApiScenario: "dashboard-demo", pwaStatus: { isOnline: false } },
  render: () => <OfflineSnapshotHarness section="services" legacyVersion />,
  play: async ({ canvasElement }) => {
    await waitForCondition(() => normalizeText(canvasElement.textContent).includes("当前没有可用的离线 Stack 数据"));
    expectStory(
      Number(globalThis.__DOCKREV_MOCK_DEBUG__?.stackResourceUsageEventSourceCalls ?? 0) === 0,
      "legacy stack snapshot should not open SSE",
    );
    expectStory(
      Number(globalThis.__DOCKREV_MOCK_DEBUG__?.stackResourceUsageHistoryCalls ?? 0) === 0,
      "legacy stack snapshot should not fetch resource history",
    );
  },
};

export const MobileHeaderLayout: Story = {
  parameters: {
    dockrevApiScenario: "dashboard-demo",
  },
  globals: { viewport: { value: "dockrevMobile", isRotated: false } },
  render: render("stack-prod"),
};

export const MobileNavigation: Story = {
  parameters: {
    dockrevApiScenario: "dashboard-demo",
  },
  globals: { viewport: { value: "dockrevMobile", isRotated: false } },
  render: render("stack-prod"),
  play: async ({ canvasElement }) => {
    const doc = canvasElement.ownerDocument;
    await waitForCondition(() => normalizeText(canvasElement.textContent).includes("当前 Stack 内未归档服务"));
    expectStory(findActiveNavLink(doc, "服务"), "mobile stack route should keep the Services navigation item active");
    const stackActions = doc.querySelector<HTMLButtonElement>('[aria-label="Stack 操作"]');
    expectStory(stackActions, "mobile Stack page should expose the Stack actions menu");
    await userEvent.click(stackActions);
    await waitForCondition(() => Boolean(doc.querySelector('[data-service-mobile-action-item="lifecycle-start"]')));
    expectStory(Boolean(doc.querySelector('[data-service-mobile-action-item="lifecycle-stop"]')), "mobile Stack menu should include stop");
    expectStory(Boolean(doc.querySelector('[data-service-mobile-action-item="lifecycle-restart"]')), "mobile Stack menu should include restart");
    expectStory(Boolean(doc.querySelector('[data-service-mobile-action-item="return-services"]')), "mobile Stack menu should include navigation");
    await userEvent.keyboard("{Escape}");
    const menuButton = doc.querySelector<HTMLButtonElement>(".mobileMenuButton");
    expectStory(menuButton, "mobile stack page should expose the service tree drawer trigger");
    await userEvent.click(menuButton);
    await waitForCondition(() => {
      const drawer = doc.querySelector("#mobileDockrevMenu");
      return Boolean(drawer && !drawer.hasAttribute("hidden") && drawer.textContent?.includes("prod"));
    });

    const serviceLink = doc.querySelector<HTMLAnchorElement>(
      '#mobileDockrevMenu a[href*="/services/stack-prod/svc-prod-api"]',
    );
    expectStory(serviceLink, "mobile stack drawer should include stack services");
    serviceLink.click();
    await waitForCondition(() => currentRoutePathname() === "/services/stack-prod/svc-prod-api");
  },
};

export const MobileServicesLayout: Story = {
  parameters: {
    dockrevApiScenario: "dashboard-demo",
  },
  globals: { viewport: { value: "dockrevMobile", isRotated: false } },
  render: render("stack-prod"),
  play: async ({ canvasElement }) => {
    await waitForCondition(() => canvasElement.querySelectorAll(".stackServicesTable .stackServiceRow").length === 3);
    const doc = canvasElement.ownerDocument;
    expectStory(tabsStaySingleLine(canvasElement), "mobile stack tabs should stay single-line");
    expectStory(pageHasNoHorizontalOverflow(doc), "mobile services layout should not overflow horizontally");
    const table = canvasElement.querySelector<HTMLElement>(".stackServicesTable");
    expectStory(Boolean(table) && table!.scrollWidth <= table!.clientWidth + 1, "mobile service cards should not require horizontal scrolling");
    expectStory(
      isVisuallyHidden(canvasElement.querySelector<HTMLElement>(".stackServicesHeader")),
      "mobile service list should visually hide the desktop table header",
    );
    expectStory(
      getComputedStyle(canvasElement.querySelector(".stackServicesTable .stackServiceRow")!).display === "grid",
      "mobile service rows should use the card grid",
    );
  },
};

export const MobileMonitoringLayout: Story = {
  parameters: {
    dockrevApiScenario: "dashboard-demo",
  },
  globals: { viewport: { value: "dockrevMobile", isRotated: false } },
  render: render("stack-prod", "monitoring"),
  play: async ({ canvasElement }) => {
    await waitForCondition(() => Boolean(canvasElement.querySelector(".stackResourceStatGrid")));
    await waitForCondition(() => chartFillsContainer(canvasElement));
    expectStory(
      getComputedStyle(canvasElement.querySelector(".stackResourceStatGrid")!).gridTemplateColumns.split(" ").length === 2,
      "mobile monitoring summary should use a two-column grid",
    );
    expectStory(
      canvasElement.querySelectorAll(".svcResourceTab").length === 5,
      "mobile monitoring toolbar should keep all metric tabs",
    );
    const doc = canvasElement.ownerDocument;
    expectStory(tabsStaySingleLine(canvasElement), "mobile monitoring tabs should stay single-line");
    expectStory(pageHasNoHorizontalOverflow(doc), "mobile monitoring layout should not overflow horizontally");
    const toolbar = canvasElement.querySelector<HTMLElement>(".stackResourceToolbar");
    const legend = canvasElement.querySelector<HTMLElement>(".stackResourceLegend");
    expectStory(Boolean(toolbar) && getComputedStyle(toolbar!).flexWrap !== "nowrap", "mobile monitoring toolbar should wrap");
    expectStory(Boolean(legend) && getComputedStyle(legend!).flexWrap === "wrap", "mobile monitoring legend should wrap");
    const networkTab = Array.from(canvasElement.querySelectorAll<HTMLButtonElement>(".svcResourceTab")).find(
      (button) => normalizeText(button.textContent) === "网络",
    );
    expectStory(networkTab, "mobile network metric tab missing");
    await userEvent.click(networkTab!);
    await waitForCondition(() => Boolean(canvasElement.querySelector(".stackResourceZeroLine")));
    await waitForCondition(() => Boolean(canvasElement.querySelector(".stackResourceAreaNegative")));
    const chart = canvasElement.querySelector<SVGSVGElement>(".stackResourceChartSvg");
    const zeroLine = canvasElement.querySelector<SVGLineElement>(".stackResourceZeroLine");
    const chartRect = chart?.getBoundingClientRect();
    const zeroRect = zeroLine?.getBoundingClientRect();
    expectStory(
      Boolean(chartRect && zeroRect) && chartRect!.width > 0 && zeroRect!.top > chartRect!.top && zeroRect!.bottom < chartRect!.bottom,
      "mobile bidirectional chart should keep the zero axis readable",
    );
  },
};

export const MobileSettingsLayout: Story = {
  parameters: {
    dockrevApiScenario: "dashboard-demo",
  },
  globals: { viewport: { value: "dockrevMobile", isRotated: false } },
  render: render("stack-prod", "settings"),
  play: async ({ canvasElement }) => {
    await waitForCondition(() => normalizeText(canvasElement.textContent).includes("自动更新结果"));
    expectStory(normalizeText(canvasElement.textContent).includes("Stack 信息"), "mobile settings should render stack info");
    expectStory(Boolean(findButton(canvasElement, "归档 Stack")), "mobile settings should keep stack actions reachable");
    const doc = canvasElement.ownerDocument;
    expectStory(tabsStaySingleLine(canvasElement), "mobile settings tabs should stay single-line");
    expectStory(pageHasNoHorizontalOverflow(doc), "mobile settings layout should not overflow horizontally");
    const infoGrid = canvasElement.querySelector<HTMLElement>(".stackSettingsInfoGrid");
    expectStory(
      Boolean(infoGrid) && infoGrid!.scrollWidth <= infoGrid!.clientWidth + 1,
      "mobile settings info grid should not require horizontal scrolling",
    );
  },
};

export const NarrowServicesLayout: Story = {
  parameters: {
    dockrevApiScenario: "dashboard-demo",
  },
  globals: { viewport: { value: "dockrevNarrow", isRotated: false } },
  render: render("stack-prod"),
  play: async ({ canvasElement }) => {
    await waitForCondition(() => canvasElement.querySelectorAll(".stackServicesTable .stackServiceRow").length === 3);
    const doc = canvasElement.ownerDocument;
    expectStory(tabsStaySingleLine(canvasElement), "narrow stack tabs should stay single-line");
    expectStory(pageHasNoHorizontalOverflow(doc), "narrow services layout should not overflow horizontally");
    const table = canvasElement.querySelector<HTMLElement>(".stackServicesTable");
    expectStory(Boolean(table) && table!.scrollWidth <= table!.clientWidth + 1, "narrow service cards should not require horizontal scrolling");
    expectStory(
      isVisuallyHidden(canvasElement.querySelector<HTMLElement>(".stackServicesHeader")),
      "narrow service list should visually hide the desktop table header",
    );
    expectStory(
      getComputedStyle(canvasElement.querySelector(".stackServicesTable .stackServiceRow")!).display === "grid",
      "narrow service rows should use the card grid",
    );
  },
};

export const IntermediateServicesLayout: Story = {
  parameters: {
    dockrevApiScenario: "dashboard-demo",
  },
  globals: { viewport: { value: "dockrevIntermediate", isRotated: false } },
  render: render("stack-prod"),
  play: async ({ canvasElement }) => {
    await waitForCondition(() => canvasElement.querySelectorAll(".stackServicesTable .stackServiceRow").length === 3);
    const doc = canvasElement.ownerDocument;
    expectStory(tabsStaySingleLine(canvasElement), "intermediate stack tabs should stay single-line");
    expectStory(pageHasNoHorizontalOverflow(doc), "intermediate services layout should not overflow horizontally");
    expectStory(
      isVisuallyHidden(canvasElement.querySelector<HTMLElement>(".stackServicesHeader")),
      "intermediate service list should use the card layout before the grid minimum width",
    );
    expectStory(
      getComputedStyle(canvasElement.querySelector(".stackServicesTable .stackServiceRow")!).display === "grid",
      "intermediate service rows should use the card grid",
    );
  },
};

export const BoundaryServicesLayout: Story = {
  parameters: {
    dockrevApiScenario: "dashboard-demo",
  },
  globals: { viewport: { value: "dockrevBoundary", isRotated: false } },
  render: render("stack-prod"),
  play: async ({ canvasElement }) => {
    await waitForCondition(() => canvasElement.querySelectorAll(".stackServicesTable .stackServiceRow").length === 3);
    const doc = canvasElement.ownerDocument;
    expectStory(tabsStaySingleLine(canvasElement), "boundary stack tabs should stay single-line");
    expectStory(pageHasNoHorizontalOverflow(doc), "boundary services layout should not overflow horizontally");
    expectStory(
      isVisuallyHidden(canvasElement.querySelector<HTMLElement>(".stackServicesHeader")),
      "960px service list should use the card layout",
    );
    expectStory(
      getComputedStyle(canvasElement.querySelector(".stackServicesTable .stackServiceRow")!).display === "grid",
      "960px service rows should use the card grid",
    );
  },
};

export const LightThemeMonitoring: Story = {
  parameters: { dockrevApiScenario: "dashboard-demo" },
  globals: { theme: "light" },
  render: render("stack-prod", "monitoring"),
  play: async ({ canvasElement }) => {
    await waitForCondition(() => Boolean(canvasElement.querySelector(".stackResourceChartSvg")));
    expectStory(canvasElement.ownerDocument.documentElement.dataset.theme === "light", "monitoring should support light theme");
  },
};

export const LifecycleRunning: Story = {
  parameters: { dockrevApiScenario: "stack-detail-lifecycle-running" },
  render: render("stack-prod"),
  play: async ({ canvasElement }) => {
    const doc = canvasElement.ownerDocument;
    await waitForCondition(() => {
      const trigger = doc.querySelector<HTMLButtonElement>('[aria-label="Stack 生命周期菜单"]');
      return Boolean(doc.querySelector('[data-service-split-action="Stack 生命周期"]') && trigger && !trigger.disabled);
    });
    const action = doc.querySelector('[data-service-split-action="Stack 生命周期"]')!;
    expectStory(action.textContent?.includes("停止"), "running Stack should default to stop");
    const menuTrigger = doc.querySelector<HTMLButtonElement>('[aria-label="Stack 生命周期菜单"]');
    expectStory(menuTrigger, "Stack lifecycle split menu should be discoverable");
    const primaryAction = action.querySelector<HTMLButtonElement>(
      ":scope > :first-child.btn, :scope > :first-child.btnTooltipAnchor > .btn",
    );
    expectStory(primaryAction, "Stack lifecycle split primary action should be present");
    const triggerStyle = getComputedStyle(menuTrigger);
    expectStory(
      triggerStyle.flexBasis === "36px" && triggerStyle.width === "36px",
      "desktop Stack lifecycle menu trigger should keep its fixed 36px width",
    );
    expectStory(
      primaryAction.getBoundingClientRect().width > menuTrigger.getBoundingClientRect().width,
      "desktop Stack lifecycle primary action should not expand the menu trigger",
    );
    await userEvent.click(menuTrigger);
    await waitForCondition(() => Boolean(doc.querySelector('[data-service-split-item="lifecycle-stop"]')));
    expectStory(Boolean(doc.querySelector('[data-service-split-item="lifecycle-start"]')), "Stack lifecycle menu should include start");
    expectStory(Boolean(doc.querySelector('[data-service-split-item="lifecycle-restart"]')), "Stack lifecycle menu should include restart");
  },
};

export const LifecycleStopped: Story = {
  parameters: { dockrevApiScenario: "stack-detail-lifecycle-stopped" },
  render: render("stack-prod"),
  play: async ({ canvasElement }) => {
    const doc = canvasElement.ownerDocument;
    await waitForCondition(() =>
      normalizeText(doc.querySelector('[data-service-split-action="Stack 生命周期"]')?.textContent).includes("启动"),
    );
  },
};

export const LifecycleUnavailable: Story = {
  parameters: { dockrevApiScenario: "stack-detail-lifecycle-partial" },
  render: render("stack-prod"),
  play: async ({ canvasElement }) => {
    const doc = canvasElement.ownerDocument;
    await waitForCondition(() =>
      Boolean(doc.querySelector('[aria-label*="Stack 生命周期：Stack 内服务运行状态不一致"]')),
    );
    const action = doc.querySelector('[data-service-split-action="Stack 生命周期"]')!;
    expectStory(action.getAttribute("aria-disabled") === "true", "partial Stack lifecycle should be disabled");
    expectStory(Boolean(doc.querySelector('[aria-label*="Stack 生命周期：Stack 内服务运行状态不一致"]')), "partial reason should be exposed");
  },
};

export const LifecycleActiveJob: Story = {
  parameters: { dockrevApiScenario: "stack-detail-lifecycle-active" },
  render: render("stack-prod"),
  play: async ({ canvasElement }) => {
    const doc = canvasElement.ownerDocument;
    await waitForCondition(() =>
      normalizeText(doc.querySelector('[data-service-split-action="Stack 生命周期"]')?.textContent).includes("操作进行中…"),
    );
    const action = doc.querySelector('[data-service-split-action="Stack 生命周期"]');
    expectStory(Boolean(action), "active Stack job should remain visible in the top action");
    const primary = action?.querySelector<HTMLButtonElement>('button');
    expectStory(primary && !primary.disabled, "active Stack job should be clickable");
    await sleep(1400);
    expectStory(doc.querySelector('[data-service-split-action="Stack 生命周期"]') === action, "active lifecycle polling should preserve the top action tree");
  },
};

export const LifecycleStopConfirmation: Story = {
  parameters: { dockrevApiScenario: "stack-detail-lifecycle-running" },
  render: render("stack-prod"),
  play: async ({ canvasElement }) => {
    const doc = canvasElement.ownerDocument;
    await waitForCondition(() => {
      const trigger = doc.querySelector<HTMLButtonElement>('[aria-label="Stack 生命周期菜单"]');
      return Boolean(trigger && !trigger.disabled);
    });
    const action = doc.querySelector('[data-service-split-action="Stack 生命周期"]')!;
    const menuTrigger = action.querySelector<HTMLButtonElement>('[aria-label="Stack 生命周期菜单"]')!;
    await userEvent.click(menuTrigger);
    await waitForCondition(() => Boolean(doc.querySelector('[data-service-split-item="lifecycle-stop"]')));
    await userEvent.click(doc.querySelector<HTMLElement>('[data-service-split-item="lifecycle-stop"]')!);
    const dialogText = () => normalizeText(doc.querySelector('[role="alertdialog"]')?.textContent);
    await waitForCondition(() => dialogText().includes("确认停止 Stack prod？"));
    expectStory(dialogText().includes("该操作会立即影响 Stack 内的 3 个服务。"), "confirmation should include Stack service count");
    const dialogButton = (label: string) =>
      Array.from(doc.querySelector('[role="alertdialog"]')?.querySelectorAll<HTMLButtonElement>("button") ?? []).find(
        (button) => normalizeText(button.textContent) === label,
      );
    await userEvent.click(dialogButton("取消")!);
    await waitForCondition(() =>
      !doc.querySelector('[role="alertdialog"]') && getComputedStyle(menuTrigger).pointerEvents !== "none",
    );
    expectStory(!globalThis.__DOCKREV_MOCK_DEBUG__?.lastLifecycleRequest, "cancelled Stack stop should not submit a request");

    await userEvent.click(menuTrigger);
    await waitForCondition(() => Boolean(doc.querySelector('[data-service-split-item="lifecycle-stop"]')));
    await userEvent.click(doc.querySelector<HTMLElement>('[data-service-split-item="lifecycle-stop"]')!);
    await waitForCondition(() => dialogText().includes("确认停止 Stack prod？"));
    await userEvent.click(dialogButton("停止")!);
    await waitForCondition(() => globalThis.__DOCKREV_MOCK_DEBUG__?.lastLifecycleRequest?.kind === "stack");
    const request = globalThis.__DOCKREV_MOCK_DEBUG__?.lastLifecycleRequest as { kind: string; action: string } | null | undefined;
    expectStory(request?.action === "stop", "confirmed Stack stop should submit stop");
  },
};
