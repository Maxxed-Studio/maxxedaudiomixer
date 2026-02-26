import { getCurrentWindow } from "@tauri-apps/api/window";

export function Titlebar() {
  const handleMinimize = () => getCurrentWindow().minimize();
  const handleMaximize = () => getCurrentWindow().toggleMaximize();
  const handleClose = () => getCurrentWindow().close();

  return (
    <div className="titlebar">
      <div className="titlebar-title">
        <span className="green">MAXXED STUDIO</span>
        {" \u2022 "}
        <span className="purple">AUDIO MIXER</span>
      </div>
      <div className="titlebar-controls">
        <button className="titlebar-btn minimize" onClick={handleMinimize} />
        <button className="titlebar-btn maximize" onClick={handleMaximize} />
        <button className="titlebar-btn close" onClick={handleClose} />
      </div>
    </div>
  );
}
