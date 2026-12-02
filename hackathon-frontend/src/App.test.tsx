import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from './App';

// テストではブラウザの URL がないので、MemoryRouter で「/ を開いた状態」を作る
test('ホームに画像とメッセージが表示される', () => {
  render(
    <MemoryRouter initialEntries={['/']}>
      <App />
    </MemoryRouter>
  );
  expect(screen.getByAltText('hasimoto')).toBeInTheDocument();
  expect(screen.getByText('そんなあ、あなたに')).toBeInTheDocument();
});

test('存在しない URL ではページが見つかりませんと表示される', () => {
  render(
    <MemoryRouter initialEntries={['/aaaa']}>
      <App />
    </MemoryRouter>
  );
  expect(screen.getByText('ページが見つかりません')).toBeInTheDocument();
});
