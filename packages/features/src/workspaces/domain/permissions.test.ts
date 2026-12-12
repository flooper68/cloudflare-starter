import { describe, expect, it } from "vitest";

import { ActionNotAllowedError } from "./errors";
import {
  ACTIONS,
  type Action,
  CREATOR_ROLE,
  can,
  DEFAULT_MEMBER_ROLE,
  isRole,
  ROLES,
  requirePermission,
  rolesAllowedTo,
} from "./permissions";

describe("permissions", () => {
  it("lets owners do everything and members read and work with files", () => {
    for (const action of Object.keys(ACTIONS) as Action[]) {
      expect(can("owner", action)).toBe(true);
    }
    expect(can("member", "apiKeys.manage")).toBe(false);
    expect(can("member", "files.read")).toBe(true);
    expect(can("member", "files.write")).toBe(true);
    expect(can("member", "members.read")).toBe(true);
    expect(can("member", "members.manage")).toBe(false);
    expect(can("member", "invitations.manage")).toBe(false);
    expect(can("member", "invitations.read")).toBe(false);
    expect(can("member", "ownership.transfer")).toBe(false);
    expect(can("member", "billing.read")).toBe(true);
    expect(can("member", "webhooks.manage")).toBe(false);
    expect(can("member", "billing.manage")).toBe(false);
  });

  it("lets members move files to the trash and restore them; only owners delete permanently", () => {
    expect(can("member", "files.delete")).toBe(true);
    expect(can("member", "trash.read")).toBe(true);
    expect(can("member", "trash.restore")).toBe(true);
    expect(can("member", "trash.purge")).toBe(false);
    expect(rolesAllowedTo("trash.purge")).toEqual(["owner"]);
  });

  it("lets every member read, write, comment on and trash notes", () => {
    for (const action of ["notes.read", "notes.write", "notes.delete"] as const)
      expect(rolesAllowedTo(action)).toEqual(["owner", "member"]);
  });

  it("lets every member run the container demo and read its runs", () => {
    for (const action of ["containers.read", "containers.run"] as const)
      expect(rolesAllowedTo(action)).toEqual(["owner", "member"]);
  });

  it("keeps someone able to manage members: the creator's role can, and transfer ownership", () => {
    expect(ACTIONS["members.manage"].length).toBeGreaterThan(0);
    expect(can(CREATOR_ROLE, "members.manage")).toBe(true);
    expect(can(CREATOR_ROLE, "ownership.transfer")).toBe(true);
  });

  it("only names known roles in the map", () => {
    expect(ROLES).toContain(DEFAULT_MEMBER_ROLE);
    for (const roles of Object.values(ACTIONS)) {
      for (const role of roles) expect(isRole(role)).toBe(true);
    }
  });

  it("lists the roles allowed to perform an action", () => {
    expect(rolesAllowedTo("members.manage")).toEqual(["owner"]);
    expect(rolesAllowedTo("files.read")).toEqual(["owner", "member"]);
  });

  it("recognises roles and rejects anything else", () => {
    expect(isRole("owner")).toBe(true);
    expect(isRole("member")).toBe(true);
    expect(isRole("admin")).toBe(false);
    expect(isRole("")).toBe(false);
  });

  it("requirePermission throws for a role without the action", () => {
    expect(() =>
      requirePermission({ role: "owner" }, "members.manage")
    ).not.toThrow();
    expect(() =>
      requirePermission({ role: "member" }, "members.manage")
    ).toThrow(ActionNotAllowedError);
  });
});

it("only owners manage workspace settings and deletion", () => {
  for (const action of [
    "workspace.manage",
    "workspace.delete",
    "workspace.export",
  ] as const) {
    expect(can("owner", action)).toBe(true);
    expect(can("member", action)).toBe(false);
  }
});
