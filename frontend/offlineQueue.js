// offline queue placeholder

export function saveOffline(action) {
  const q = JSON.parse(localStorage.getItem('queue') || '[]');
  q.push(action);
  localStorage.setItem('queue', JSON.stringify(q));
}

export function syncQueue(send) {
  const q = JSON.parse(localStorage.getItem('queue') || '[]');
  q.forEach(send);
  localStorage.removeItem('queue');
}
