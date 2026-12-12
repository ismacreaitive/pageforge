// Vercel serverless function: Magic Hour video generation proxy for PageForge.
// Keeps MAGIC_HOUR_API_KEY and VIDEO_TOOL_ACCESS_CODE in Vercel env vars.
const API_BASE = 'https://api.magichour.ai';
const RESOLUTION = '480p';
const MAX_PROMPT_LENGTH = 4000;
const DEFAULT_MODEL = 'ltx-2.5';
const FREE_MODELS = {
  'ltx-2.5': {maxDuration: 60, minDuration: 1, audio: true},
  'minimax-h3': {maxDuration: 30, minDuration: 1, audio: true},
  'wan-2.2': {maxDuration: 15, minDuration: 3, audio: false}
};

class ProviderError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'ProviderError';
    this.status = status;
  }
}

function jsonResponse(res, body, status = 200) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.status(status).json(body);
}

async function providerRequest(path, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  let response;
  try {
    response = await fetch(API_BASE + path, {
      ...options,
      signal: controller.signal,
      headers: {
        Authorization: 'Bearer ' + process.env.MAGIC_HOUR_API_KEY,
        Accept: 'application/json',
        ...(options.headers || {})
      }
    });
  } catch (error) {
    if (error && error.name === 'AbortError') {
      throw new ProviderError('Magic Hour did not answer in time. Try again later.', 504);
    }
    throw new ProviderError('Could not reach Magic Hour. Check the video function and try again.', 502);
  } finally {
    clearTimeout(timer);
  }

  const text = await response.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new ProviderError('Magic Hour returned an unreadable response.', 502);
  }
  if (!response.ok) {
    const message = data && typeof data.message === 'string' ? data.message :
      data && data.error && typeof data.error.message === 'string' ? data.error.message :
      'Magic Hour returned HTTP ' + response.status + '.';
    const status = response.status === 401 ? 502 :
      response.status === 402 ? 402 :
      response.status >= 400 && response.status < 500 ? 400 : 502;
    throw new ProviderError(message, status);
  }
  return data;
}

async function getAccount() {
  const account = await providerRequest('/v1/account');
  if (typeof account.credits !== 'number' || typeof account.tier !== 'string' ||
      !account.auto_reload || typeof account.auto_reload.status !== 'string') {
    throw new ProviderError('Magic Hour account response is missing free-tier or Auto Reload details.', 502);
  }
  return account;
}

function eligibility(account) {
  if (account.tier !== 'free' || account.subscription !== null) {
    return {allowed: false, reason: 'Free-only mode is enabled. Use a Magic Hour account with no paid subscription.'};
  }
  if (account.auto_reload.status !== 'disabled') {
    return {allowed: false, reason: 'Disable Magic Hour Auto Reload before using this free-only integration.'};
  }
  return {allowed: true, reason: ''};
}

function validateModel(value) {
  const model = value == null ? DEFAULT_MODEL : value;
  if (typeof model !== 'string' || !Object.prototype.hasOwnProperty.call(FREE_MODELS, model)) {
    throw new ProviderError('Choose a supported free-plan video model.', 400);
  }
  return model;
}

function validateDuration(value, model) {
  const duration = Number(value);
  const limits = FREE_MODELS[model];
  if (!Number.isInteger(duration) || duration < limits.minDuration || duration > limits.maxDuration) {
    throw new ProviderError('Clip length is not supported by ' + model + '.', 400);
  }
  if (model === 'wan-2.2' && duration > 10 && duration !== 15) {
    throw new ProviderError('Wan 2.2 supports clips from 3 to 10 seconds, or 15 seconds.', 400);
  }
  return duration;
}

function validateAspectRatio(value) {
  if (!['16:9', '9:16', '1:1'].includes(value)) {
    throw new ProviderError('Choose a supported aspect ratio.', 400);
  }
  return value;
}

function validateAudio(value, model) {
  if (value !== undefined && typeof value !== 'boolean') {
    throw new ProviderError('Audio must be enabled or disabled.', 400);
  }
  const audio = value === true;
  if (audio && !FREE_MODELS[model].audio) {
    throw new ProviderError(model + ' does not support generated audio.', 400);
  }
  return audio;
}

function estimateUrl(duration, audio, model) {
  const url = new URL('/v1/estimate/video', API_BASE);
  url.searchParams.set('tool', 'text-to-video');
  url.searchParams.set('model', model);
  url.searchParams.set('resolution', RESOLUTION);
  url.searchParams.set('end_seconds', String(duration));
  url.searchParams.set('audio', String(Boolean(audio)));
  return url.pathname + url.search;
}

function accessMatches(supplied, expected) {
  if (typeof supplied !== 'string' || supplied.length !== expected.length) return false;
  let difference = 0;
  for (let index = 0; index < expected.length; index++) {
    difference |= supplied.charCodeAt(index) ^ expected.charCodeAt(index);
  }
  return difference === 0;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return jsonResponse(res, {error: 'Use POST for this endpoint.'}, 405);
  }
  if (!process.env.MAGIC_HOUR_API_KEY || !process.env.VIDEO_TOOL_ACCESS_CODE) {
    return jsonResponse(res, {error: 'The site owner has not configured the video API key and private beta access code in Vercel.'}, 503);
  }

  const contentLength = Number(req.headers['content-length'] || 0);
  if (contentLength > 12000) {
    return jsonResponse(res, {error: 'Request is too large.'}, 413);
  }

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = null; } }
  if (!body || !accessMatches(body.accessCode, process.env.VIDEO_TOOL_ACCESS_CODE)) {
    return jsonResponse(res, {error: 'Invalid private beta access code.'}, 403);
  }

  try {
    if (body.action === 'estimate') {
      const model = validateModel(body.model);
      const duration = validateDuration(body.duration, model);
      const audio = validateAudio(body.audio, model);
      const account = await getAccount();
      const estimate = await providerRequest(estimateUrl(duration, audio, model));
      if (typeof estimate.estimated_credits !== 'number') {
        throw new ProviderError('Magic Hour did not return a valid credit estimate.', 502);
      }
      const access = eligibility(account);
      return jsonResponse(res, {
        allowed: access.allowed,
        reason: access.reason,
        model,
        resolution: RESOLUTION,
        estimatedCredits: estimate.estimated_credits,
        availableCredits: account.credits,
        freePlan: account.tier === 'free' && account.subscription === null,
        autoReloadStatus: account.auto_reload.status
      });
    }

    if (body.action === 'generate') {
      const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
      if (!prompt || prompt.length > MAX_PROMPT_LENGTH) {
        throw new ProviderError('Enter a video prompt of 1 to 4,000 characters.', 400);
      }
      const model = validateModel(body.model);
      const duration = validateDuration(body.duration, model);
      const aspectRatio = validateAspectRatio(body.aspectRatio);
      const audio = validateAudio(body.audio, model);
      const requestKey = typeof body.requestKey === 'string' && /^[A-Za-z0-9_-]{8,100}$/.test(body.requestKey) ?
        body.requestKey : '';
      if (!requestKey) {
        throw new ProviderError('A valid generation request ID is required.', 400);
      }

      const account = await getAccount();
      const access = eligibility(account);
      if (!access.allowed) return jsonResponse(res, {error: access.reason}, 403);

      const estimate = await providerRequest(estimateUrl(duration, audio, model));
      if (typeof estimate.estimated_credits !== 'number') {
        throw new ProviderError('Magic Hour did not return a valid credit estimate.', 502);
      }
      if (account.credits < estimate.estimated_credits) {
        return jsonResponse(res, {
          error: 'There are not enough existing free-account credits for this clip. Shorten it or use the browser animatic.',
          estimatedCredits: estimate.estimated_credits,
          availableCredits: account.credits
        }, 402);
      }

      const result = await providerRequest('/v1/text-to-video', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': requestKey
        },
        body: JSON.stringify({
          name: 'PageForge prompt video',
          end_seconds: duration,
          aspect_ratio: aspectRatio,
          model,
          resolution: RESOLUTION,
          audio,
          style: {prompt}
        })
      });
      if (typeof result.id !== 'string' || typeof result.credits_charged !== 'number') {
        throw new ProviderError('Magic Hour accepted the request but returned no project ID or credit estimate.', 502);
      }
      return jsonResponse(res, {id: result.id, creditsCharged: result.credits_charged});
    }

    if (body.action === 'status') {
      if (typeof body.projectId !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(body.projectId)) {
        throw new ProviderError('A valid video project ID is required.', 400);
      }
      const result = await providerRequest('/v1/video-projects/' + encodeURIComponent(body.projectId));
      const downloads = Array.isArray(result.downloads) ? result.downloads
        .filter(file => file && typeof file.url === 'string' && file.url.startsWith('https://'))
        .map(file => ({
          url: file.url,
          fileName: typeof file.file_name === 'string' ? file.file_name : 'generated-video.mp4'
        })) : [];
      return jsonResponse(res, {
        id: result.id,
        status: result.status,
        creditsCharged: Number(result.credits_charged || 0),
        error: result.error && typeof result.error.message === 'string' ? result.error.message : '',
        downloads
      });
    }

    return jsonResponse(res, {error: 'Unsupported action.'}, 400);
  } catch (error) {
    if (error instanceof ProviderError) {
      return jsonResponse(res, {error: error.message}, error.status);
    }
    console.error('Prompt video function failed:', error);
    return jsonResponse(res, {error: 'The video request failed unexpectedly. Please try again later.'}, 500);
  }
}
