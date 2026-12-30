// Sends people back to the login page once their session has ended, and logs out on the server.
const plainFetch = window.fetch;
window.fetch = async (...args) => {
  const response = await plainFetch(...args);
  if (response.status === 401 && String(args[0]).startsWith('api/')) {
    localStorage.removeItem('currentUser');
    window.location.href = 'login.html';
  }
  return response;
};

window.logout = async () => {
  await plainFetch('api/logout', { method: 'POST' }).catch(() => {});
  localStorage.removeItem('currentUser');
  localStorage.removeItem('activeLink');
  window.location.href = 'index.html';
};
