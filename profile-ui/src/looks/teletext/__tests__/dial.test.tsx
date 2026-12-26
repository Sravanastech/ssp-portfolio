import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { beforeEach, expect, it } from "vitest";
import look from "../look-teletext";

function Where() {
  return <output>{useLocation().pathname}</output>;
}
const { HeroStage } = look;
const open = () =>
  render(
    <MemoryRouter>
      <HeroStage />
      <Where />
    </MemoryRouter>,
  );
const dial = (number: string) => {
  for (const key of number) fireEvent.keyDown(document.body, { key });
};

beforeEach(() => localStorage.clear());

it("opens a listed page number", () => {
  const { container } = open();
  dial("101");
  expect(container.querySelector("output")).toHaveTextContent(/^\/work\/.+/);
});

it("can be switched off, and stays off on the next visit", () => {
  const first = open();
  fireEvent.click(
    screen.getByRole("button", { name: "Type a page number: on" }),
  );
  dial("101");
  expect(first.container.querySelector("output")).toHaveTextContent(/^\/$/);
  first.unmount();
  const second = open();
  expect(
    screen.getByRole("button", { name: "Type a page number: off" }),
  ).toBeInTheDocument();
  dial("101");
  expect(second.container.querySelector("output")).toHaveTextContent(/^\/$/);
});
