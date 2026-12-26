--!nonstrict
-- ============================================================================
--  Space FPS · Roblox 이식 — ServerKernel (ModuleScript, ServerScriptService.Server)
--  서버 Script 들(DataService · EconomyService · OutfitApplier · ModeService ·
--  CombatService · MapBuilder)은 서로 require 할 수 없으므로(각각 독립 Script),
--  이 ModuleScript 하나를 공유해 서비스 등록/조회와 간단한 이벤트를 주고받는다.
--  Rojo 는 src/server/*.luau 중 .server.luau 가 아닌 파일을 ModuleScript 로 만든다.
--
--  사용법
--    local Kernel = require(script.Parent:WaitForChild("ServerKernel"))
--    Kernel.provide("Data", DataServiceTable)        -- 서비스 등록
--    local Data = Kernel.waitFor("Data")             -- 다른 Script 가 기다렸다 받기 (최대 30초)
--    Kernel.on("profileChanged", function(player) … end)   -- 간단한 이벤트
--    Kernel.emit("profileChanged", player)
-- ============================================================================

local Kernel = {}

Kernel.services = {}
Kernel.listeners = {}

function Kernel.provide(name: string, service)
    Kernel.services[name] = service
end

function Kernel.get(name: string)
    return Kernel.services[name]
end

-- 다른 Script 가 등록될 때까지 기다린다 (등록 순서에 의존하지 않도록)
function Kernel.waitFor(name: string, timeout: number?)
    local waited = 0
    local limit = timeout or 30
    while Kernel.services[name] == nil and waited < limit do
        task.wait(0.05)
        waited += 0.05
    end
    if Kernel.services[name] == nil then
        warn("[ServerKernel] 서비스 '" .. tostring(name) .. "' 를 기다리다 시간 초과")
    end
    return Kernel.services[name]
end

function Kernel.on(event: string, fn: (...any) -> ())
    local list = Kernel.listeners[event]
    if not list then
        list = {}
        Kernel.listeners[event] = list
    end
    table.insert(list, fn)
    return function()
        local i = table.find(list, fn)
        if i then table.remove(list, i) end
    end
end

function Kernel.emit(event: string, ...)
    local list = Kernel.listeners[event]
    if not list then return end
    for _, fn in ipairs(list) do
        local ok, err = pcall(fn, ...)
        if not ok then
            warn("[ServerKernel] 이벤트 '" .. tostring(event) .. "' 처리 오류: " .. tostring(err))
        end
    end
end

return Kernel
