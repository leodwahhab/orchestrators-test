export default function FieldError({ id, message }) {
  return (
    <div role="alert" id={id} className="field-error">
      {message && <p>{message}</p>}
    </div>
  );
}
