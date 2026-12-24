// What Node and Bun share about running packages, as npx and bunx do.
import {regex} from './allow-by-default.mjs';

/**
 * Tools that change databases and deployments and have their own Canonic pack.
 * An Allow for running any package leaves them out: some of those packs review
 * them only as a fallback, and others do not cover npx or bunx.
 */
export const ownPackTools = '(?:prisma7?|@prisma/prisma7|wrangler|cdk|aws-cdk|supabase)(?:@.*)?';
/** A package to run that is neither an option nor one of those tools. */
export const otherPackage = {not: regex(`(?s)(?:-.*|${ownPackTools})`)};

/** A package from somewhere other than the registry. */
export const remotePattern = String.raw`(?:(?:[^-].*@)?(?:https?|git|git\+[a-z]+|ssh|file|link|github|gitlab|bitbucket|gist):.*|[^-].*@[\w.-]+/[\w.-]+(?:#.*)?)`;
export const shells = ['bash', 'sh', 'zsh', 'fish', 'sudo', 'ssh', 'curl', 'wget'];
