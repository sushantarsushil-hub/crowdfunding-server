/**
 * Credit packages defined strictly on the server-side.
 * Prices and credit quantities are never trusted from the client.
 */
const CREDIT_PACKAGES = {
  credits_100: {
    id: 'credits_100',
    packageId: 'credits_100',
    name: 'Starter Package - 100 Credits',
    credits: 100,
    amountUSD: 10,
    amountCents: 1000,
  },
  credits_300: {
    id: 'credits_300',
    packageId: 'credits_300',
    name: 'Growth Package - 300 Credits',
    credits: 300,
    amountUSD: 25,
    amountCents: 2500,
  },
  credits_800: {
    id: 'credits_800',
    packageId: 'credits_800',
    name: 'Pro Package - 800 Credits',
    credits: 800,
    amountUSD: 60,
    amountCents: 6000,
  },
  credits_1500: {
    id: 'credits_1500',
    packageId: 'credits_1500',
    name: 'Ultimate Package - 1500 Credits',
    credits: 1500,
    amountUSD: 110,
    amountCents: 11000,
  },
  // Aliases for pkg_ prefix
  pkg_100: {
    id: 'credits_100',
    packageId: 'credits_100',
    name: 'Starter Package - 100 Credits',
    credits: 100,
    amountUSD: 10,
    amountCents: 1000,
  },
  pkg_300: {
    id: 'credits_300',
    packageId: 'credits_300',
    name: 'Growth Package - 300 Credits',
    credits: 300,
    amountUSD: 25,
    amountCents: 2500,
  },
  pkg_800: {
    id: 'credits_800',
    packageId: 'credits_800',
    name: 'Pro Package - 800 Credits',
    credits: 800,
    amountUSD: 60,
    amountCents: 6000,
  },
  pkg_1500: {
    id: 'credits_1500',
    packageId: 'credits_1500',
    name: 'Ultimate Package - 1500 Credits',
    credits: 1500,
    amountUSD: 110,
    amountCents: 11000,
  },
};

module.exports = CREDIT_PACKAGES;
