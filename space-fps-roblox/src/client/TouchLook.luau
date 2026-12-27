--!strict
-- TouchLook — 빈 화면을 끌어 시점을 돌리는 보조 장치
--   평소에는 로블록스 기본 카메라가 돌린다. 손가락을 끌었는데도 기본 카메라가 돌지 않을 때만 대신 돌려서
--   두 배로 돌아가는 일이 없다. 안전 구역(대기실·커뮤니티) 3인칭에서는 마우스 왼쪽 끌기로도 돌릴 수 있다.
local Players = game:GetService("Players")
local UserInputService = game:GetService("UserInputService")

local TouchLook = {}

local SPEED_TOUCH = math.rad(0.45) -- rad/px
local SPEED_MOUSE = math.rad(0.4)
local DECIDE_PX = 10 -- 이만큼 옆으로 끈 뒤에 기본 카메라가 반응했는지 판단한다
local STICK_FRAMES = { "DynamicThumbstickFrame", "ThumbstickFrame", "JumpButton" }

type Drag = { mouse: boolean, last: Vector3, dx: number, dy: number, px: number, turned: number }

local drags: { [InputObject]: Drag } = {}
local mouseDrag: Drag? = nil
local helping = false -- 기본 카메라가 반응하지 않는 것으로 판단됨 (다시 반응하면 풀린다)
local lastYaw: number? = nil

local playerGui = Players.LocalPlayer:WaitForChild("PlayerGui") :: PlayerGui

local function inside(g: GuiObject, x: number, y: number): boolean
    local p, z = g.AbsolutePosition, g.AbsoluteSize
    return x >= p.X and y >= p.Y and x <= p.X + z.X and y <= p.Y + z.Y
end

-- 버튼·창·엄지스틱 위에서 시작한 터치는 시점 회전이 아니다
local function onControl(pos: Vector3): boolean
    for _, g in playerGui:GetGuiObjectsAtPosition(pos.X, pos.Y) do
        if g.Active or g:IsA("GuiButton") then return true end
    end
    local touchGui = playerGui:FindFirstChild("TouchGui")
    if touchGui and (touchGui :: ScreenGui).Enabled then
        for _, name in STICK_FRAMES do
            local f = touchGui:FindFirstChild(name, true)
            if f and f:IsA("GuiObject") and f.Visible and inside(f, pos.X, pos.Y) then return true end
        end
    end
    return false
end

local function newDrag(pos: Vector3, mouse: boolean): Drag
    return { mouse = mouse, last = pos, dx = 0, dy = 0, px = 0, turned = 0 }
end

UserInputService.InputBegan:Connect(function(inp, processed)
    if inp.UserInputType == Enum.UserInputType.Touch then
        if not onControl(inp.Position) then drags[inp] = newDrag(inp.Position, false) end
    elseif inp.UserInputType == Enum.UserInputType.MouseButton1 and not processed then
        mouseDrag = newDrag(inp.Position, true)
    end
end)

UserInputService.InputChanged:Connect(function(inp)
    local d = drags[inp]
    if not d and inp.UserInputType == Enum.UserInputType.MouseMovement then d = mouseDrag :: Drag end
    if not d then return end
    d.dx += inp.Position.X - d.last.X
    d.dy += inp.Position.Y - d.last.Y
    d.last = inp.Position
end)

UserInputService.InputEnded:Connect(function(inp)
    drags[inp] = nil
    if inp.UserInputType == Enum.UserInputType.MouseButton1 then mouseDrag = nil end
end)

local function clear()
    table.clear(drags)
    mouseDrag = nil
end
UserInputService.WindowFocusReleased:Connect(clear)

local function yawOf(cam: Camera): number
    local _, y = cam.CFrame:ToOrientation()
    return y
end

-- 기본 카메라가 이번 프레임의 자세를 정한 직후에 부른다 → 더 돌려야 할 (좌우, 상하) 라디안
function TouchLook.step(cam: Camera, freeMouse: boolean): (number, number)
    local yaw = yawOf(cam)
    local turned = lastYaw and math.atan2(math.sin(yaw - lastYaw), math.cos(yaw - lastYaw)) or 0

    local m = mouseDrag
    if m then
        local dx, dy = m.dx, m.dy
        m.dx, m.dy = 0, 0
        if freeMouse and UserInputService.MouseBehavior == Enum.MouseBehavior.Default then
            return -dx * SPEED_MOUSE, -dy * SPEED_MOUSE * 0.75
        end
    end

    local d: Drag? = nil
    local count = 0
    for _, v in drags do
        d = v
        count += 1
    end
    if count ~= 1 or not d then -- 두 손가락은 확대·축소
        for _, v in drags do v.dx, v.dy = 0, 0 end
        return 0, 0
    end
    local dx, dy = d.dx, d.dy
    d.dx, d.dy = 0, 0
    if dx ~= 0 then
        d.px += math.abs(dx)
        d.turned -= turned * math.sign(dx) -- 오른쪽으로 끌면 왼쪽으로 돌아야 정상
        if d.px >= DECIDE_PX then
            helping = d.turned < d.px * math.rad(0.05)
            d.px, d.turned = 0, 0
        end
    end
    if not helping then return 0, 0 end
    return -dx * SPEED_TOUCH, -dy * SPEED_TOUCH * 0.75
end

-- 이 프레임의 카메라를 모두 정한 뒤에 부른다 (다음 프레임에 기본 카메라가 돌린 양을 재는 기준)
function TouchLook.done(cam: Camera)
    lastYaw = yawOf(cam)
end

return TouchLook