import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error?.message || 'Unknown error' };
  }

  componentDidCatch(error: Error) {
    // Keep error visible in console for debugging without leaving users on a blank white page
    console.error('[SeoulMetroMap] Caught UI error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            height: '100dvh',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
            textAlign: 'center',
            background: '#f8f7f4',
            color: '#111827',
            fontFamily: 'system-ui, sans-serif',
          }}
        >
          <div style={{ fontSize: 20, fontWeight: 700, marginBottom: 8 }}>
            畫面暫時發生錯誤
          </div>
          <p style={{ fontSize: 13, color: '#6b7280', maxWidth: 320, margin: '0 0 18px' }}>
            {this.state.message}
          </p>
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false, message: '' });
              window.location.reload();
            }}
            style={{
              border: 'none',
              background: '#111827',
              color: '#ffffff',
              padding: '10px 20px',
              borderRadius: 10,
              fontSize: 14,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            重新載入首爾地圖
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
