module.exports = {
  ci: {
    collect: {
      // Static build, no API: pages render their logged-out / empty states, which is what we measure.
      startServerCommand: 'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
      startServerReadyPattern: 'Local:',
      url: [
        'http://127.0.0.1:4173/',
        'http://127.0.0.1:4173/tools',
        'http://127.0.0.1:4173/worksheets/new',
        'http://127.0.0.1:4173/exam-plan',
      ],
      // Three runs, not one: a single unaveraged run put all three tool routes at 0.84 against
      // an 0.85 floor (#836), which is a lottery rather than a measurement.
      numberOfRuns: 3,
      settings: {
        preset: 'desktop',
        chromeFlags: '--no-sandbox --disable-dev-shm-usage',
      },
    },
    assert: {
      assertions: {
        'categories:performance': ['error', { minScore: 0.85 }],
        'categories:accessibility': ['error', { minScore: 0.95 }],
      },
    },
    upload: {
      target: 'filesystem',
      outputDir: '.lighthouseci',
    },
  },
};
