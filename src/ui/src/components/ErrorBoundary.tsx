import { Component, ErrorInfo, ReactNode } from 'react';

export class ErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean, error: Error | null }> {
    constructor(props: { children: ReactNode }) {
        super(props);
        this.state = { hasError: false, error: null };
    }

    static getDerivedStateFromError(error: Error) {
        return { hasError: true, error };
    }

    componentDidCatch(error: Error, errorInfo: ErrorInfo) {
        console.error("Uncaught error:", error, errorInfo);
    }

    render() {
        if (this.state.hasError) {
            return (
                <div className="flex flex-col items-center justify-center h-screen bg-background text-foreground p-8">
                    <div className="max-w-2xl w-full bg-destructive/10 border border-destructive rounded-lg p-6">
                        <h1 className="text-2xl font-bold text-destructive mb-4">Something went wrong</h1>
                        <p className="text-muted-foreground mb-4">
                            The application encountered an unexpected error.
                        </p>
                        <div className="bg-muted p-4 rounded overflow-auto max-h-[300px] text-xs font-mono mb-4">
                            <div className="font-bold mb-1">{this.state.error?.toString()}</div>
                            <div className="text-muted-foreground">{this.state.error?.stack}</div>
                        </div>
                        <button
                            className="px-4 py-2 bg-primary text-primary-foreground rounded hover:bg-primary/90 transition-colors"
                            onClick={() => {
                                // Try to clear local storage or recover?
                                window.location.reload();
                            }}
                        >
                            Reload Application
                        </button>
                    </div>
                </div>
            );
        }

        return this.props.children;
    }
}
