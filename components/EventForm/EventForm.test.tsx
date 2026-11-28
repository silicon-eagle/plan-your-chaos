import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { EventForm } from "@/components/EventForm/EventForm";

const icons = [
  { id: 1, name: "Cat", fileName: "cat" },
  { id: 2, name: "Star", fileName: "star" },
];

describe("EventForm", () => {
  const action = vi.fn();

  it("locks all-day times while keeping both dates editable and submitted", () => {
    const { container } = render(
      <EventForm
        action={action}
        initialDate="2026-07-24"
        users={[]}
        activeUserId={1}
        icons={icons}
        defaultIconId={1}
      />,
    );

    fireEvent.click(screen.getByRole("checkbox", { name: "All day" }));
    expect(screen.getByLabelText("Starts")).toHaveAttribute("type", "date");
    expect(screen.getByLabelText("Starts time")).toHaveValue("00:00");
    expect(screen.getByLabelText("Starts time")).toHaveAttribute("readonly");
    expect(screen.getByLabelText("Ends time")).toHaveValue("23:59");
    expect(screen.getByLabelText("Ends time")).toHaveAttribute("readonly");

    fireEvent.change(screen.getByLabelText("Ends"), {
      target: { value: "2026-07-27" },
    });
    fireEvent.change(screen.getByLabelText("Starts"), {
      target: { value: "2026-07-25" },
    });
    const data = new FormData(container.querySelector("form")!);
    expect(data.get("startsAt")).toBe("2026-07-25T00:00");
    expect(data.get("endsAt")).toBe("2026-07-27T23:59");

    fireEvent.click(screen.getByRole("checkbox", { name: "All day" }));
    expect(screen.getByLabelText("Starts")).toHaveAttribute("type", "datetime-local");
    fireEvent.change(screen.getByLabelText("Starts"), {
      target: { value: "2026-07-25T18:00" },
    });
    expect(screen.getByLabelText("Ends")).toHaveValue("2026-07-25T19:00");
  });

  it("locks the times of an existing all-day multi-day event on opening", () => {
    const { container } = render(
      <EventForm
        action={action}
        initialDate="2026-07-24"
        users={[]}
        activeUserId={1}
        icons={icons}
        defaultIconId={1}
        initialValues={{
          title: "Trip", startsAt: "2026-07-24T18:00", endsAt: "2026-07-27T19:00",
          allDay: true, hidden: false, userId: 1, notes: "", attendantIds: [], contactIds: [], iconId: 1,
        }}
      />,
    );
    expect(screen.getByLabelText("Starts")).toHaveValue("2026-07-24");
    expect(screen.getByLabelText("Ends")).toHaveValue("2026-07-27");
    const data = new FormData(container.querySelector("form")!);
    expect(data.get("startsAt")).toBe("2026-07-24T00:00");
    expect(data.get("endsAt")).toBe("2026-07-27T23:59");
  });

  it.each([false, true])("excludes Admin attendance, including saved selections (editing: %s)", (editing) => {
    const { container } = render(
      <EventForm
        action={action}
        initialDate="2026-07-24"
        users={[
          { id: 2, name: "Tim", roleId: 2 },
          { id: 3, name: "Visitor", roleId: 3 },
          { id: 4, name: "Admin", roleId: 1 },
        ]}
        activeUserId={2}
        icons={icons}
        defaultIconId={1}
        initialValues={editing ? {
          title: "Dinner", startsAt: "2026-07-24T18:00", endsAt: "2026-07-24T19:00",
          allDay: false, hidden: false, userId: 2, notes: "",
          attendantIds: [2, 3, 4], contactIds: [], iconId: 1,
        } : undefined}
      />,
    );
    expect(screen.getByRole("checkbox", { name: "Tim" })).toBeInTheDocument();
    expect(screen.queryByRole("checkbox", { name: "Visitor" })).not.toBeInTheDocument();
    expect(screen.queryByRole("checkbox", { name: "Admin" })).not.toBeInTheDocument();
    expect(new FormData(container.querySelector("form")!).getAll("attendantIds")).not.toContain("4");
    expect(screen.queryByRole("button", { name: "Show other attendees" })).not.toBeInTheDocument();
  });

  it("submits saved and newly selected contacts independently of household IDs while collapsed", () => {
    const { container } = render(
      <EventForm
        action={action}
        initialDate="2026-07-24"
        users={[
          { id: 2, name: "Tim", roleId: 2 },
        ]}
        contacts={[{ id: 2, name: "Visitor" }, { id: 5, name: "Guest" }]}
        activeUserId={2}
        icons={icons}
        defaultIconId={1}
        initialValues={{
          title: "Dinner", startsAt: "2026-07-24T18:00", endsAt: "2026-07-24T19:00",
          allDay: false, hidden: false, userId: 2, notes: "",
          attendantIds: [2], contactIds: [2], iconId: 1,
        }}
      />,
    );
    const form = container.querySelector("form")!;
    expect(screen.queryByRole("checkbox", { name: "Visitor" })).not.toBeInTheDocument();
    expect(new FormData(form).getAll("attendantIds")).toEqual(["2"]);
    expect(new FormData(form).getAll("contactIds")).toEqual(["2"]);
    fireEvent.click(screen.getByRole("button", { name: "Show other attendees" }));
    expect(screen.getByText("Other attendees")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Visitor" })).toBeChecked();
    fireEvent.click(screen.getByRole("checkbox", { name: "Visitor" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Guest" }));
    fireEvent.click(screen.getByRole("button", { name: "Hide other attendees" }));
    expect(new FormData(form).getAll("attendantIds")).toEqual(["2"]);
    expect(new FormData(form).getAll("contactIds")).toEqual(["5"]);
    fireEvent.click(screen.getByRole("button", { name: "Show other attendees" }));
    expect(screen.getByRole("checkbox", { name: "Guest" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Visitor" })).not.toBeChecked();
  });

  it("distinguishes only same-name contacts and links their cards without leaving the draft", () => {
    const { container } = render(
      <EventForm action={action} initialDate="2026-07-24" activeUserId={2}
        users={[]} icons={icons} defaultIconId={1}
        contacts={[{ id: 2, name: "Sam" }, { id: 3, name: "SAM" }, { id: 4, name: "Jo" }]}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Show other attendees" }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Sam.*contact #3/i }));
    expect(new FormData(container.querySelector("form")!).getAll("contactIds")).toEqual(["3"]);
    for (const id of [2, 3]) {
      const link = screen.getByRole("link", { name: new RegExp(`contact #${id}`, "i") });
      expect(link).toHaveAttribute("href", `/contacts/${id}`);
      expect(link).toHaveAttribute("target", "_blank");
    }
    expect(screen.getByRole("checkbox", { name: "Jo" })).toBeVisible();
    expect(screen.getAllByRole("link")).toHaveLength(2);
  });

  it("preserves the current owner and hidden flag when editing", () => {
    render(
      <EventForm
        action={action}
        initialDate="2026-07-24"
        users={[{ id: 1, name: "Tim", roleId: 2 }, { id: 2, name: "Veerle", roleId: 2 }]}
        activeUserId={1}
        icons={icons}
        defaultIconId={1}
        initialValues={{
          title: "Dinner", startsAt: "2026-07-24T18:00", endsAt: "2026-07-24T19:00",
          allDay: false, hidden: true, userId: 2, notes: "", attendantIds: [], contactIds: [], iconId: 1,
        }}
      />,
    );
    expect(screen.getByRole("combobox", { name: "Organiser" })).toHaveValue("2");
    expect(screen.getByRole("checkbox", { name: "Hidden from readers" })).toBeChecked();
  });

  it("offers only Users as organisers and includes hidden visibility", () => {
    render(
      <EventForm
        action={action}
        initialDate="2026-07-24"
        users={[
          { id: 1, name: "Tim", roleId: 2 },
          { id: 2, name: "Veerle", roleId: 2 },
          { id: 3, name: "Reader", roleId: 3 },
          { id: 4, name: "Admin", roleId: 1 },
        ]}
        activeUserId={1}
        icons={icons}
        defaultIconId={1}
      />,
    );
    const owner = screen.getByRole("combobox", { name: "Organiser" });
    expect(owner).toHaveValue("1");
    expect(screen.queryByRole("option", { name: "Reader" })).not.toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Admin" })).not.toBeInTheDocument();
    fireEvent.change(owner, { target: { value: "2" } });
    expect(owner).toHaveValue("2");
    expect(screen.getByRole("checkbox", { name: "Hidden from readers" })).not.toBeChecked();
  });

  it("shows the default yellow icon and allows another icon to be selected", () => {
    const { container } = render(
      <EventForm
        action={action}
        initialDate="2026-07-24"
        users={[]}
        activeUserId={1}
        icons={icons}
        defaultIconId={1}
      />,
    );

    expect(screen.getByRole("img", { name: "Cat icon" })).toHaveAttribute(
      "style",
      expect.stringContaining("/icons/yellow/cat-yellow.png"),
    );

    fireEvent.click(screen.getByRole("button", { name: "Select icon" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Select Star icon" }),
    );

    expect(screen.getByRole("img", { name: "Star icon" })).toHaveAttribute(
      "style",
      expect.stringContaining("/icons/yellow/star-yellow.png"),
    );
    expect(
      container.querySelector('input[name="iconId"]'),
    ).toHaveValue("2");
    expect(screen.getByRole("button", { name: "Select icon" })).toHaveFocus();
    expect(screen.queryByRole("button", { name: "Select Cat icon" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Select all event icons" })).not.toBeInTheDocument();
  });

  it("keeps the native date-time inputs without extra buttons", () => {
    render(
      <EventForm
        action={action}
        initialDate="2026-07-24"
        users={[]}
        activeUserId={1}
        icons={icons}
        defaultIconId={1}
      />,
    );

    expect(screen.getByLabelText("Starts")).toHaveAttribute(
      "type",
      "datetime-local",
    );
    expect(screen.getByLabelText("Ends")).toHaveAttribute(
      "type",
      "datetime-local",
    );
    expect(
      screen.queryByRole("button", {
        name: /choose .* date and time/i,
      }),
    ).not.toBeInTheDocument();
  });

  it("keeps the inline form picker open when another field is clicked", () => {
    render(
      <EventForm
        action={action}
        initialDate="2026-07-24"
        users={[]}
        activeUserId={1}
        icons={icons}
        defaultIconId={1}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Select icon" }));
    fireEvent.pointerDown(screen.getByLabelText("Title"));
    expect(screen.getByRole("button", { name: "Select Cat icon" })).toBeInTheDocument();
  });

  it("moves the end time to one hour after the selected start time", () => {
    render(
      <EventForm
        action={action}
        initialDate="2026-07-24"
        users={[]}
        activeUserId={1}
        icons={icons}
        defaultIconId={1}
      />,
    );

    fireEvent.change(screen.getByLabelText("Starts"), {
      target: { value: "2026-07-24T23:30" },
    });

    expect(screen.getByLabelText("Ends")).toHaveValue(
      "2026-07-25T00:30",
    );
  });
});
