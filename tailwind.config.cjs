module.exports = {
  content: ['./renderer/index.html', './renderer/src/**/*.{js,jsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      boxShadow: {
        soft: '0 24px 80px rgba(0, 0, 0, 0.08)',
      },
    },
  },
  plugins: [],
};
