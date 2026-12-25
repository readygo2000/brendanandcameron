import { afterEach, expect, test, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { Guests } from "./Guests";
import { ReviewLights } from "@/components/devices/ReviewLights";

vi.mock("@/components/layout/AppLayout", () => ({AppLayout: ({children}: {children: React.ReactNode}) => children}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {auth: {getSession: async () => ({data: {session: {access_token:"fake"}}})}}
}));
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

test("approval requires a future expiration and explicit confirmation", async () => {
  const request = vi.fn().mockImplementation(async () => Response.json([]));
  vi.stubGlobal("fetch",request);
  vi.stubGlobal("confirm",() => false);
  render(<Guests/>);
  await screen.findByText("No guests yet.");
  fireEvent.change(screen.getByLabelText("Google email"),{target:{value:"Guest@example.org"}});
  const date = screen.getByLabelText(/Access ends/);
  fireEvent.change(date,{target:{value:"2001-01-01T12:00"}});
  fireEvent.click(screen.getByText("Save guest access"));
  expect(screen.getByRole("status")).toHaveTextContent("future expiration");
  fireEvent.change(date,{target:{value:"2099-01-01T12:00"}});
  fireEvent.click(screen.getByText("Save guest access"));
  expect(request).toHaveBeenCalledTimes(1);
  vi.stubGlobal("confirm",() => true);
  fireEvent.click(screen.getByText("Save guest access"));
  await screen.findByText(/Access saved/);
  expect(request.mock.calls[1][0]).toBe("/rest/v1/rpc/manage_guest");
  expect(JSON.parse(request.mock.calls[1][1].body)).toEqual({
    address:"guest@example.org",action:"grant",until_at:new Date("2099-01-01T12:00").toISOString()
  });
});

test("production never reports acceptance alone as confirmed", async () => {
  vi.stubEnv("VITE_COTTAGE_PRODUCTION","yes");
  vi.stubEnv("VITE_LAMP_TEST","lights");
  vi.stubGlobal("confirm",() => true);
  vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(Response.json({accepted:true}))
    .mockResolvedValueOnce(new Response("",{status:429}))
    .mockResolvedValueOnce(Response.json({accepted:true,confirmed:true})));
  render(<ReviewLights device={{id:"test",name:"Hall",device_type:"Light-On/Off"}} isAdmin/>);
  const on = screen.getByRole("button",{name:"Hall On"});
  fireEvent.click(on);
  await screen.findByText(/Unconfirmed/);
  fireEvent.click(on);
  await screen.findByText(/Too many requests/);
  fireEvent.click(on);
  await screen.findByText(/Last confirmed On/);
});
