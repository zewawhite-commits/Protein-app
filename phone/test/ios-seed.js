// Test copies only: a person with a plan already, and a lunch reminder two minutes from now.
(function () {
  if (localStorage.getItem('protein-app')) return;
  var t = new Date(Date.now() + 150000), z = function (n) { return String(n).padStart(2, '0'); };
  localStorage.setItem('protein-app', JSON.stringify({ version: 2, state: { profile: { bodyWeightKg: 70, heightCm: 170, age: 30, sex: 'female', activity: 'moderate', goals: ['maintain'], country: 'United States' },
    settings: { theme: 'light', onboarded: true, reminders: { enabled: true, breakfast: '03:33', lunch: z(t.getHours()) + ':' + z(t.getMinutes()), dinner: '03:34', streakOn: false, waterOn: false } },
    entries: [], exercises: [], scheduledWorkouts: [], workoutLogs: [], water: {}, sleep: {}, steps: {}, weights: [] } }));
  addEventListener('load', function () { setTimeout(function () { window.Capacitor.Plugins.LocalNotifications.requestPermissions().then(function () { location.reload(); }); }, 4000); });
})();
