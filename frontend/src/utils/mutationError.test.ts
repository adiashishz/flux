import { AxiosError, AxiosHeaders } from "axios"
import { describe, expect, it } from "vitest"
import { CONNECTION_ERROR, describeMutationError } from "./mutationError"

function httpError(status: number, data: unknown) {
  const config = { headers: new AxiosHeaders() }
  return new AxiosError("failed", "ERR", config, null, { status, data, statusText: "", headers: {}, config })
}

describe("describeMutationError", () => {
  it("treats a network failure as retryable", () => {
    expect(describeMutationError(new AxiosError("Network Error"))).toEqual({ message: CONNECTION_ERROR, retryable: true })
  })

  it("treats a server error as retryable", () => {
    expect(describeMutationError(httpError(502, "Bad gateway"))).toEqual({ message: CONNECTION_ERROR, retryable: true })
  })

  it("shows DRF's detail for a rejected change", () => {
    expect(describeMutationError(httpError(404, { detail: "Not found." }))).toEqual({
      message: "Not found.",
      retryable: false,
    })
  })

  it("shows the first field error", () => {
    expect(describeMutationError(httpError(400, { color: ["Not a valid choice."] })).message).toBe("Not a valid choice.")
  })

  it("falls back when the body has no reason", () => {
    expect(describeMutationError(httpError(400, "")).message).toBe("Couldn't save that change.")
  })
})
