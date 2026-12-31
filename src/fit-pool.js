const MOST_WORKERS = 4;

export const poolSize = (cores = 4) => Math.min(MOST_WORKERS, Math.max(1, cores - 2));

export const workerCity = ({ city, dims, terrain, footprints, landmarks }) => ({
  dims,
  origin: city.origin,
  bbox: city.core_bbox,
  terrain: terrain && { ...terrain, walkDistricts: city.walk_districts || [] },
  footprints,
  landmarks: landmarks.map(({ id, lat, lon, model }) => ({ id, lat, lon, model })),
});

const startWorker = () => new Worker(new URL('./fit-worker.js', import.meta.url), { type: 'module' });

export function createFitPool({ setUp, size, start = startWorker }) {
  const waiting = [];
  const jobs = new Map();
  const workers = new Set();
  let closed = false;

  function retire(worker) {
    worker.terminate();
    workers.delete(worker);
    if (worker.job != null) settle(worker.job, new Error('a landmark worker stopped'));
    if (!workers.size) for (const index of waiting.splice(0)) settle(index, new Error('no landmark worker is left'));
  }
  function settle(index, error, built) {
    const job = jobs.get(index);
    if (!job || job.done) return;
    job.done = true;
    if (error) job.reject(error);
    else job.resolve(built);
  }
  function feed(worker) {
    worker.job = waiting.shift() ?? null;
    if (worker.job != null) worker.postMessage({ index: worker.job });
  }
  for (let i = 0; i < size; i++) {
    let worker;
    try {
      worker = start();
    } catch {
      break;
    }
    worker.job = null;
    workers.add(worker);
    worker.onmessage = ({ data }) => {
      settle(data.index, data.error ? new Error(data.error) : null, data.built);
      feed(worker);
    };
    worker.onerror = (event) => {
      event.preventDefault?.();
      retire(worker);
    };
    worker.postMessage({ setUp });
  }

  function build(index) {
    if (jobs.has(index)) return jobs.get(index).promise;
    const job = { done: false };
    job.promise = new Promise((resolve, reject) => Object.assign(job, { resolve, reject }));
    job.promise.catch(() => {});
    jobs.set(index, job);
    if (closed || !workers.size) settle(index, new Error('no landmark worker is left'));
    else {
      waiting.push(index);
      const free = [...workers].find((worker) => worker.job == null);
      if (free) feed(free);
    }
    return job.promise;
  }
  function close() {
    closed = true;
    for (const worker of [...workers]) retire(worker);
  }
  return { build, close };
}
