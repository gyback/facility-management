import { startStack, stopStack } from "./stack.ts";

/** Playwright runs the function that this returns after the last test. */
export default function globalSetup() {
  try {
    startStack();
  } catch (error) {
    stopStack();
    throw error;
  }
  return stopStack;
}
