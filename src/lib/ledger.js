/**
 * Forge Storage ledger for AuditReady. Per policy page we persist:
 *  - baseline:    {version, checkedAt} — last policy version we processed
 *  - links:       {issueKeys, linkedVersions: {KEY: policyVersionAtLinkTime}}
 *  - reviews:     {KEY: {reviewedVersion, reviewedAt, reviewedBy}}
 *  - reviewTasks: {controlKey: reviewTaskKey}
 */

import { storage } from '@forge/api';
import { storageKeys } from './constants.js';

async function getJson(key, fallback) {
  const value = await storage.get(key);
  return value === undefined || value === null ? fallback : value;
}

export async function getBaseline(pageId) {
  return getJson(storageKeys.baseline(pageId), null);
}

export async function setBaseline(pageId, version) {
  await storage.set(storageKeys.baseline(pageId), {
    version,
    checkedAt: new Date().toISOString(),
  });
}

export async function getLinks(pageId) {
  return getJson(storageKeys.links(pageId), { issueKeys: [], linkedVersions: {} });
}

export async function setLinks(pageId, links) {
  await storage.set(storageKeys.links(pageId), links);
}

export async function getReviews(pageId) {
  return getJson(storageKeys.reviews(pageId), {});
}

export async function setReviews(pageId, reviews) {
  await storage.set(storageKeys.reviews(pageId), reviews);
}

/** Record reviews for several controls at once (e.g. "mark all reviewed"). */
export async function recordReviews(pageId, issueKeys, reviewedVersion, reviewedBy) {
  const reviews = await getReviews(pageId);
  const reviewedAt = new Date().toISOString();
  for (const key of issueKeys) {
    reviews[key] = { reviewedVersion, reviewedAt, reviewedBy: reviewedBy || null };
  }
  await setReviews(pageId, reviews);
  return reviews;
}

export async function getReviewTaskMap(pageId) {
  return getJson(storageKeys.reviewTasks(pageId), {});
}

export async function recordReviewTask(pageId, controlKey, taskKey) {
  const map = await getReviewTaskMap(pageId);
  map[controlKey] = taskKey;
  await storage.set(storageKeys.reviewTasks(pageId), map);
  return map;
}
