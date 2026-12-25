import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// The ports are set in stack.env.
export const webUrl = "http://localhost:5273";
export const apiUrl = "http://localhost:5202";

const repositoryRoot = fileURLToPath(new URL("../..", import.meta.url));
const logFolder = fileURLToPath(new URL("../test-results/", import.meta.url));

/**
 * The environment without the variables that docker-compose.yml reads. Compose would prefer them to
 * the values in stack.env. CI keeps them, because it chooses the images that way.
 */
function composeEnvironment(): NodeJS.ProcessEnv {
  if (process.env.CI !== undefined) return process.env;
  const composeFile = readFileSync(`${repositoryRoot}docker-compose.yml`, "utf8");
  const names = new Set(Array.from(composeFile.matchAll(/\$\{(\w+)/g), ([, name]) => name));
  return Object.fromEntries(Object.entries(process.env).filter(([name]) => !names.has(name)));
}

/** Runs Docker Compose on the tests' own project, never on a development or staging stack. */
function compose(args: string[], { capture = false } = {}): string {
  const options = [
    ["--project-name", "facility-management-e2e"],
    ["--env-file", "web/e2e/stack.env"],
    ["--file", "docker-compose.yml"],
    ["--file", "web/e2e/docker-compose.yml"],
  ].flat();
  const output = execFileSync("docker", ["compose", ...options, ...args], {
    cwd: repositoryRoot,
    env: composeEnvironment(),
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    stdio: ["ignore", capture ? "pipe" : "inherit", "inherit"],
  });
  return capture ? output : "";
}

function removeStack() {
  // Nothing in it is kept, so don't wait for the containers to shut down cleanly.
  compose(["down", "--volumes", "--remove-orphans", "--timeout", "0"]);
}

/** Starts the stack with an empty database. */
export function startStack() {
  // Left behind by a run that was interrupted.
  removeStack();
  compose(["up", "--detach", "--wait", "--wait-timeout", "180"]);
}

/** Saves the containers' logs in test-results/ and removes the stack with its database. */
export function stopStack() {
  try {
    mkdirSync(logFolder, { recursive: true });
    writeFileSync(
      `${logFolder}stack.log`,
      compose(["logs", "--no-color", "--timestamps"], { capture: true }),
    );
  } finally {
    removeStack();
  }
}

/** Creates the first facility and returns the token of its administrator invitation. */
export function bootstrapFacility(name: string, capacity: number): string {
  const output = compose(
    ["run", "--rm", "migrate", "bootstrap"].concat(
      ["--facility-name", name],
      ["--capacity", String(capacity)],
    ),
    { capture: true },
  );
  const token = /#token=(\S+)/.exec(output)?.[1];
  if (token === undefined) throw new Error("bootstrap did not print an invitation link.");
  return decodeURIComponent(token);
}
