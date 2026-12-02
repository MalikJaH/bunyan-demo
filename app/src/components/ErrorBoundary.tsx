import { Component, type ErrorInfo, type ReactNode } from 'react';
import { reportError } from '../lib/errors';
import { href } from '../lib/router';

interface Props { children: ReactNode; resetKey?: string }
interface State { error: Error | null; resetKey?: string }

/** Catches render errors so one broken page doesn't blank the whole app. Resets when `resetKey` (the route) changes. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, resetKey: this.props.resetKey };

  static getDerivedStateFromError(error: Error): Partial<State> { return { error }; }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    return props.resetKey !== state.resetKey ? { error: null, resetKey: props.resetKey } : null;
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    reportError(Object.assign(error, { stack: `${error.stack ?? ''}\n${info.componentStack ?? ''}` }), 'render');
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="panel empty" role="alert">
        <p className="bad-text">حدث خطأ غير متوقع في هذه الصفحة.</p>
        <p>بياناتك المحفوظة لم تتأثر. أعد تحميل الصفحة، وإن تكرر الخطأ أرسل لنا وصف ما كنت تفعله.</p>
        <div className="actions">
          <button className="btn small" onClick={() => window.location.reload()}>إعادة التحميل</button>
          <a className="btn ghost small" href={href.projects()}>العودة إلى الدراسات</a>
        </div>
        <details className="err-details"><summary>تفاصيل تقنية</summary><code dir="ltr">{this.state.error.message}</code></details>
      </div>
    );
  }
}
