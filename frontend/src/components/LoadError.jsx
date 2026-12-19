export default function LoadError({ message, onRetry }) {
  return (
    <div className="load-error" role="alert">
      <p>{message}</p>
      <button type="button" className="button-secondary" onClick={onRetry}>
        Try again
      </button>
    </div>
  )
}
