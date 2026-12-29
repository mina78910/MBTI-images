// Keep the sign-in request in the original click handler. On mobile, Firebase
// prepares its sign-in iframe during initialization. Waiting inside a click
// can consume Safari's short user-activation window.
const redirectKey = "MBTI-images:google-login-pending";

function consumeRedirectFlag() {
  try {
    if (sessionStorage.getItem(redirectKey) !== "1") return false;
    sessionStorage.removeItem(redirectKey);
    return true;
  } catch {
    return false;
  }
}

export function bindLogin({ popup, redirect, result, showMenu, showError }) {
  const login = document.getElementById("loginButton");
  const sameTab = document.getElementById("loginInTab");
  const help = document.getElementById("loginHelp");
  const message = document.getElementById("loginMessage");
  let ready = false;
  let busy = false;
  let signedIn = false;

  function update() {
    login.disabled = !ready || busy || signedIn;
    sameTab.disabled = login.disabled;
    login.textContent = !ready ? "ログイン準備中…" : busy ? "ログイン中…" : "管理者ログイン";
  }

  function hint(text = "", offerRedirect = false) {
    message.textContent = text;
    sameTab.hidden = !offerRedirect;
    help.hidden = !text;
    // On a narrow screen the menu itself scrolls and the next action may
    // otherwise appear below its bottom edge.
    // Wait for the busy label to revert, since the buttons may wrap.
    if (text) queueMicrotask(() => {
      if (!help.hidden) help.scrollIntoView({ block: "nearest" });
    });
  }

  async function start(inTab) {
    if (!ready || busy || signedIn) return;
    busy = true;
    update();
    hint();
    try {
      if (inTab) {
        try {
          // A single flag for this tab only. Firebase manages all login data.
          sessionStorage.setItem(redirectKey, "1");
        } catch {
          hint("このタブではログイン状態を保持できません。通常のブラウザタブからもう一度お試しください。");
          return;
        }
        await redirect();
      } else {
        await popup();
      }
    } catch (error) {
      if (inTab) consumeRedirectFlag();
      if (signedIn) return;
      if (!inTab && error?.code === "auth/popup-blocked") {
        hint("Googleの画面を開けませんでした。もう一度「管理者ログイン」を押すか、このタブで続けてください。", true);
      } else if (error?.code === "auth/popup-closed-by-user" || error?.code === "auth/cancelled-popup-request") {
        hint("ログインをキャンセルしました。");
      } else {
        showError(error);
      }
    } finally {
      busy = false;
      update();
    }
  }

  async function finishRedirect() {
    // Third-party storage may be unavailable on Safari. Never relaunch
    // the redirect automatically when an authentication result is missing.
    busy = true;
    showMenu();
    update();
    try {
      const credential = await result();
      if (!credential?.user && !signedIn) {
        hint("ログインを確認できませんでした。通常のタブで「管理者ログイン」をお試しください。");
      }
    } catch (error) {
      if (!signedIn) showError(error);
    } finally {
      busy = false;
      update();
    }
  }

  login.addEventListener("click", () => start(false));
  sameTab.addEventListener("click", () => start(true));
  window.addEventListener("pageshow", event => {
    // A back/forward-cache restore can resume a page awaiting navigation.
    if (event.persisted && consumeRedirectFlag()) {
      busy = false;
      update();
      if (!signedIn) hint("ログインを中断しました。もう一度お試しください。");
    }
  });
  update();

  return function authChanged(user) {
    const initial = !ready;
    ready = true;
    signedIn = Boolean(user);
    if (signedIn) hint();
    update();
    if (initial && consumeRedirectFlag()) return finishRedirect();
  };
}
