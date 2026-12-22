export default function LoadError({ onRetry, buttonRef }) {
  return (
    <div className="load-error">
      <div role="alert">
        <h2>We couldn't load your tasks</h2>
        <p>Check that the server is running, then try again.</p>
      </div>
      <button
        type="button"
        className="button button-primary"
        onClick={onRetry}
        ref={buttonRef}
      >
        Try again
      </button>
    </div>
  );
}
