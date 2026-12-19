import React from 'react';
import { readStoredLanguage } from '../lib/i18n';

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    const isRu = readStoredLanguage() === 'ru';
    let readable = isRu
      ? 'Произошла непредвиденная ошибка. Попробуйте обновить страницу.'
      : 'An unexpected error occurred. Try refreshing the page.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed && typeof parsed.error === 'string') {
        if (parsed.error.toLowerCase().includes('quota')) {
          readable = isRu
            ? 'Превышен дневной лимит запросов базы данных. Попробуйте позже.'
            : 'Daily database quota exceeded. Please try again later.';
        } else if (parsed.error.toLowerCase().includes('permission')) {
          readable = isRu
            ? 'Недостаточно прав для выполнения этого действия.'
            : 'Insufficient permissions for this action.';
        }
      }
    } catch {
      if (error.message && error.message.length < 180) {
        readable = error.message;
      }
    }
    return { hasError: true, errorMessage: readable };
  }

  componentDidCatch(error: Error) {
    console.error('Application error boundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      const isRu = readStoredLanguage() === 'ru';
      return (
        <div className="min-h-screen bg-[#090909] text-[#f5f5f5] flex items-center justify-center p-6">
          <div className="max-w-md w-full border border-white/15 bg-[#111111] p-8 space-y-5">
            <h1 className="font-display text-lg font-semibold tracking-tight">
              {isRu ? 'Ошибка приложения' : 'Application Error'}
            </h1>
            <p className="text-sm text-neutral-400 leading-relaxed">
              {this.state.errorMessage}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 text-sm font-semibold bg-[#f5f5f5] text-[#090909] hover:bg-white transition-colors cursor-pointer whitespace-nowrap"
            >
              {isRu ? 'Обновить страницу' : 'Reload page'}
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
