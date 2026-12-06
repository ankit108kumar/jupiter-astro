(function () {
  "use strict";
  const admins = new Set([
    "ankitraj.kumar64@gmail.com",
    "rosstriebbiani@gmail.com",
    "ankit.onlinemeetings@gmail.com",
    "consult@jupiterastrology108.com"
  ]);
  const anchor = document.getElementById("knowledgeStudioLauncher");
  if (!anchor) return;
  function sync(user) {
    const email = String(user && user.email || "").trim().toLowerCase();
    anchor.hidden = !user || !admins.has(email);
  }
  window.addEventListener("ja-auth-state-changed", event => sync(event.detail && event.detail.user));
  if (window.jaAuthReady && typeof window.jaAuthReady.then === "function") {
    window.jaAuthReady.then(sync).catch(() => sync(null));
  } else {
    sync(window.jaAuthUser || null);
  }
})();