/**
 * Forge KVS Storage ledger for AuditReady. Per policy page we persist:
 *  - baseline:    {version, checkedAt} — last policy version we processed
 *  - links:       {issueKeys, linkedVersions: {KEY: policyVersionAtLinkTime}}
 *  - reviews:     {KEY: {reviewedVersion, reviewedAt, reviewedBy, reviewedByName, note}}
 *  - reviewTasks: {controlKey: reviewTaskKey}
 *  - packs:       [{pageId, title, url, policyVersion, verdict, readinessPct, generatedAt, generatedBy}]
 */

import kvsPkg from '@forge/kvs';
import { storageKeys } from './constants.js';

const kvs = kvsPkg.kvs || (kvsPkg.default && kvsPkg.default.kvs) || kvsPkg;

async function getJson(key, fallback) {
  const value = await kvs.get(key);
  return value === undefined || value === null ? fallback : value;
}

export async function getBaseline(pageId) {
  return getJson(storageKeys.baseline(pageId), null);
}

export async function setBaseline(pageId, version) {
  await kvs.set(storageKeys.baseline(pageId), {
    version,
    checkedAt: new Date().toISOString(),
  });
}

export async function getLinks(pageId) {
  return getJson(storageKeys.links(pageId), { issueKeys: [], linkedVersions: {} });
}

export async function setLinks(pageId, links) {
  await kvs.set(storageKeys.links(pageId), links);
}

export async function getReviews(pageId) {
  return getJson(storageKeys.reviews(pageId), {});
}

export async function setReviews(pageId, reviews) {
  await kvs.set(storageKeys.reviews(pageId), reviews);
}

/** Record reviews for one or more controls at a given policy version. */
export async function recordReviews(
  pageId,
  issueKeys,
  reviewedVersion,
  reviewedBy,
  { reviewedByName = null, note = null } = {},
) {
  const reviews = await getReviews(pageId);
  const reviewedAt = new Date().toISOString();
  for (const key of issueKeys) {
    reviews[key] = {
      reviewedVersion,
      reviewedAt,
      reviewedBy: reviewedBy || null,
      reviewedByName: reviewedByName || null,
      note: note || null,
    };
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
  await kvs.set(storageKeys.reviewTasks(pageId), map);
  return map;
}

/** Return the most recent generated evidence packs for a policy page (newest first). */
export async function getEvidencePacks(pageId) {
  return getJson(storageKeys.packs(pageId), []);
}

/** Prepend a newly generated evidence pack snapshot record (retains latest 5). */
export async function recordEvidencePack(pageId, packRecord) {
  const existing = await getEvidencePacks(pageId);
  const next = [packRecord, ...existing.filter((p) => p && p.pageId !== packRecord.pageId)].slice(0, 5);
  await kvs.set(storageKeys.packs(pageId), next);
  return next;
}
