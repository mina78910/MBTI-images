// Node 22+. Use stub controls and a fake tab; never call Google or Firebase.
import assert from "node:assert/strict";
import { bindLogin } from "../gallery-login.js";

const tab = new Map();
globalThis.sessionStorage = {
  setItem: (key, value) => tab.set(key, value),
  getItem: key => tab.get(key),
  removeItem: key => tab.delete(key)
};

function setup({ popup, redirect, result } = {}) {
  const controls = {};
  const errors = [];
  let opens = 0;
  function control() {
    return { scrollIntoView() { this.revealed = true; }, addEventListener(event, handler) { this[event] = handler; } };
  }
  globalThis.document = { getElementById: id => controls[id] = control() };
  globalThis.window = control();
  const authChanged = bindLogin({
    popup: popup ?? (() => assert.fail("Unexpected popup")),
    redirect: redirect ?? (() => assert.fail("Unexpected navigation")),
    result: result ?? (() => assert.fail("Unexpected result request")),
    showMenu: () => opens++,
    showError: error => errors.push(error)
  });
  return { ...controls, authChanged, errors, menuOpened: () => opens };
}

const blocked = async () => { throw { code: "auth/popup-blocked" }; };
let started = 0;
let resolvePopup;
const ui = setup({ popup() { started++; return new Promise(done => { resolvePopup = done; }); } });
assert.equal(ui.loginButton.disabled, true);
await ui.loginButton.click();
assert.equal(started, 0);
ui.authChanged(null);
assert.equal(ui.loginButton.disabled, false);
const first = ui.loginButton.click();
assert.equal(started, 1, "open in the click, not after an await");
await ui.loginButton.click();
assert.equal(started, 1, "do not start a second popup");
ui.authChanged({ uid: "admin" });
resolvePopup();
await first;
assert.equal(ui.loginButton.disabled, true);
ui.authChanged(null);
assert.equal(ui.loginButton.disabled, false);
assert.deepEqual(ui.errors, []);

async function beginRedirect() {
  let navigations = 0;
  const flow = setup({ popup: blocked, redirect: () => { navigations++; return new Promise(() => {}); } });
  flow.authChanged(null);
  await flow.loginButton.click();
  assert.equal(flow.loginHelp.hidden, false);
  assert.equal(flow.loginHelp.revealed, true);
  assert.equal(flow.loginInTab.hidden, false);
  assert.equal(navigations, 0);
  flow.loginInTab.click();
  assert.equal(navigations, 1);
  assert.equal(flow.loginButton.disabled, true);
  assert.deepEqual([...tab.values()], ["1"]);
  return flow;
}
await beginRedirect();
let completed = setup({ result: async () => ({user: {uid:"admin"}}) });
await completed.authChanged({uid:"admin"});
assert.equal(completed.menuOpened(), 1);
assert.equal(completed.loginHelp.hidden, true);
assert.equal(tab.size, 0);
assert.deepEqual(completed.errors, []);
await beginRedirect();
const missing = setup({ result: async () => null });
await missing.authChanged(null);
assert.equal(missing.loginInTab.hidden, true);
assert.equal(missing.loginHelp.hidden, false);
assert.equal(missing.loginButton.disabled, false);
assert.equal(tab.size, 0);
assert.deepEqual(missing.errors, []);
const restored = await beginRedirect();
window.pageshow({persisted:true});
assert.equal(restored.loginButton.disabled, false);
assert.equal(tab.size, 0);
const cancelled = setup({ popup: async () => { throw {code:"auth/popup-closed-by-user"}; } });
cancelled.authChanged(null);
await cancelled.loginButton.click();
assert.equal(cancelled.loginInTab.hidden, true);
assert.deepEqual(cancelled.errors, []);
const otherError = setup({ popup: async () => { throw {code:"auth/unauthorized-domain"}; } });
otherError.authChanged(null);
await otherError.loginButton.click();
assert.equal(otherError.loginInTab.hidden, true);
assert.deepEqual(otherError.errors, [{code:"auth/unauthorized-domain"}]);
const fail = setup({ popup: blocked, redirect: async () => { throw {code:"auth/network-request-failed"}; } });
fail.authChanged(null);
await fail.loginButton.click();
await fail.loginInTab.click();
assert.equal(tab.size, 0);
assert.equal(fail.loginButton.disabled, false);
assert.deepEqual(fail.errors, [{code:"auth/network-request-failed"}]);
const noStorage = setup({ popup: blocked });
Object.defineProperty(globalThis, "sessionStorage", {get(){throw Error("No storage")}});
noStorage.authChanged(null);
await noStorage.loginButton.click();
await noStorage.loginInTab.click();
assert.equal(noStorage.loginButton.disabled, false);
assert.equal(noStorage.loginInTab.hidden, true);
assert.deepEqual(noStorage.errors, []);
console.log("PASS login readiness, immediate popup, double click, sign-out, blocked, redirect, missing result, cache restore, cancel, domain, network and storage errors");
