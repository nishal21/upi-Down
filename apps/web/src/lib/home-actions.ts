let pendingMyBanks = false;

export function requestMyBanks() {
  pendingMyBanks = true;
  window.dispatchEvent(new Event("upidown-my-banks"));
}

export function hasMyBanksRequest() {
  return pendingMyBanks;
}

export function consumeMyBanksRequest() {
  pendingMyBanks = false;
}
