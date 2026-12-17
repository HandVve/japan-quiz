import { useEffect, useState } from 'react';

/** iPhone 上提示“添加到主屏幕”，装好后自动隐藏 */
export function InstallTip() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const ua = navigator.userAgent;
    const isIos =
      /iphone|ipad|ipod/i.test(ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as unknown as { standalone?: boolean }).standalone === true;
    const hidden = localStorage.getItem('japan-hide-install-tip') === '1';
    setVisible(isIos && !standalone && !hidden);
  }, []);

  if (!visible) return null;

  return (
    <div className="install-tip">
      <div>
        <strong>装到主屏幕，用起来像 App</strong>
        <p>用 Safari 打开本页 → 点底部「分享」→「添加到主屏幕」。之后都从主屏幕图标进入。</p>
      </div>
      <button
        type="button"
        className="link-btn"
        onClick={() => {
          localStorage.setItem('japan-hide-install-tip', '1');
          setVisible(false);
        }}
      >
        知道了
      </button>
    </div>
  );
}
