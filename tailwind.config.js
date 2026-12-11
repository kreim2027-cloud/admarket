/** AD MARKET design tokens */
module.exports = {
  content: ['./index.html', './app.js'],
  theme: {
    extend: {
      colors: { bg: '#0B0B0D', card: '#141416', line: '#24242A', gold: '#D4AF37', ink: '#F2F2F2', muted: '#9A9AA0' },
      fontFamily: { sans: ['Tajawal', 'system-ui', 'sans-serif'] },
      fontSize: {
        t12: ['12px', { lineHeight: '18px' }], t14: ['14px', { lineHeight: '22px' }],
        t16: ['16px', { lineHeight: '26px' }], t20: ['20px', { lineHeight: '30px' }],
        t28: ['28px', { lineHeight: '38px' }],
      },
      borderRadius: { card: '14px', btn: '10px' },
      spacing: { s1: '4px', s2: '8px', s3: '12px', s4: '16px', s5: '20px', s6: '24px', s7: '28px' },
    },
  },
  plugins: [require('daisyui')],
  daisyui: {
    logs: false,
    themes: [{
      admarket: {
        'primary': '#D4AF37', 'primary-content': '#0B0B0D',
        'secondary': '#9A9AA0', 'secondary-content': '#0B0B0D',
        'accent': '#D4AF37', 'accent-content': '#0B0B0D',
        'neutral': '#141416', 'neutral-content': '#F2F2F2',
        'base-100': '#0B0B0D', 'base-200': '#141416', 'base-300': '#24242A', 'base-content': '#F2F2F2',
        'info': '#9A9AA0', 'success': '#D4AF37', 'warning': '#D4AF37', 'error': '#9A9AA0',
        '--rounded-box': '14px', '--rounded-btn': '10px', '--rounded-badge': '999px',
        '--border-btn': '1px', '--tab-radius': '10px',
      },
    }],
  },
};
