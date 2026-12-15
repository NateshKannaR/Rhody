// Rebuild with npx tailwindcss@3.4.17 -m -o backend/public/utilities.css
module.exports = {
  content: ['./backend/public/index.html', './backend/public/*.js'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        rpObsidian: '#07090E',
        rpCard: '#0E131F',
        rpCardElevated: '#141A29',
        rpCyan: '#00F0FF',
        rpAmber: '#FFB703',
        rpCrimson: '#FF3366',
        rpEmerald: '#10B981',
        rpAzure: '#38BDF8'
      },
      fontFamily: {
        sans: ['Space Grotesk', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['Space Mono', 'JetBrains Mono', 'SFMono-Regular', 'Consolas', 'monospace']
      }
    }
  }
};
