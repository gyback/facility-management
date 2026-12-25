import { ApiError, NetworkError } from "@/api/api-error";
import type { ValidationError } from "@/api/client";
import { intl } from "@/test/intl";
import { act, renderHook } from "@testing-library/react";
import { useForm } from "react-hook-form";
import { describe, expect, it } from "vitest";
import { setServerErrors } from "./set-server-errors";

interface Values {
  name: string;
  capacity: number;
}

const required: ValidationError = { code: "required", message: "Server text", parameters: {} };

function apply(error: Error) {
  const { result } = renderHook(() => {
    const form = useForm<Values>({ defaultValues: { name: "", capacity: 1 } });
    // Reading the errors subscribes the hook to them.
    return { form, errors: form.formState.errors };
  });
  let allShown = false;
  act(() => {
    allShown = setServerErrors(error, ["name", "capacity"], result.current.form.setError, intl);
  });
  return { allShown, errors: result.current.errors };
}

const validationFailed = (errors: Record<string, ValidationError[]>) =>
  new ApiError(400, {
    type: "",
    title: "",
    status: 400,
    code: "validation-failed",
    traceId: "",
    errors,
  });

describe("setServerErrors", () => {
  it("shows a translated error on the field with the property's name", () => {
    const { allShown, errors } = apply(validationFailed({ name: [required] }));

    expect(allShown).toBe(true);
    expect(errors.name).toMatchObject({ type: "required", message: "This is required." });
    expect(errors.capacity).toBeUndefined();
  });

  it("reports an error on a property without a field", () => {
    const { allShown, errors } = apply(validationFailed({ name: [required], note: [required] }));

    expect(allShown).toBe(false);
    expect(errors.name).toBeDefined();
  });

  it("leaves other failures to the form", () => {
    expect(apply(new NetworkError(null)).allShown).toBe(false);
  });
});
