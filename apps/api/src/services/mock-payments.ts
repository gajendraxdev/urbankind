/** No network, credentials, card details, transfers or real-fund records exist in this adapter. */
export function mockPaymentResult(outcome: "success" | "failure") {
  return {
    mode: "mock" as const,
    status: outcome === "success" ? ("succeeded" as const) : ("failed" as const),
  };
}
