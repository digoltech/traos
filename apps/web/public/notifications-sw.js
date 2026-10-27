/* Notification-only worker: no fetch handler or offline caching of account data. */
self.addEventListener("push", (event) => {
  let payload;
  try {
    payload = event.data?.json();
  } catch {
    return;
  }
  if (!payload) return;
  const path =
    typeof payload.path === "string" &&
    /^\/(?:dashboard(?:\/[^?#\\]*)?|billing|settings(?:\?tab=notifications)?)$/.test(
      payload.path,
    )
      ? payload.path
      : "/dashboard/notifications";
  event.waitUntil(
    self.registration
      .showNotification("Traos by DigolTech", {
        body: "You have a new workspace update. Open Traos to view it.",
        icon: "/icon.svg",
        tag: payload.tag || "workspace-update",
        data: { path },
      })
      .then(async () => {
        const tabs = await self.clients.matchAll({
          type: "window",
          includeUncontrolled: true,
        });
        for (const tab of tabs)
          tab.postMessage({ type: "notifications-changed" });
      }),
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const path = event.notification.data?.path || "/dashboard/notifications";
  const destination = new URL(path, self.location.origin);
  if (destination.origin !== self.location.origin) return;
  event.waitUntil(
    (async () => {
      const tabs = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      const tab = tabs.find(
        (tab) => new URL(tab.url).origin === self.location.origin,
      );
      if (tab) {
        await tab.navigate(destination.href);
        await tab.focus();
      } else await self.clients.openWindow(destination.href);
    })(),
  );
});
