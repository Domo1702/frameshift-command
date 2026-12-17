# CMake toolchain for cross-compiling the Tactical HUD helper to 64-bit Windows inside the preview builder image,
# with clang-cl, lld-link and the Microsoft CRT and Windows SDK that xwin unpacked to /opt/xwin.
set(CMAKE_SYSTEM_NAME Windows)
set(CMAKE_SYSTEM_PROCESSOR AMD64)

set(CMAKE_C_COMPILER clang-cl)
set(CMAKE_CXX_COMPILER clang-cl)
set(CMAKE_LINKER lld-link)
set(CMAKE_AR llvm-lib)
set(CMAKE_RC_COMPILER llvm-rc)
set(CMAKE_MT llvm-mt)

set(xwin /opt/xwin)
set(xwin_flags "--target=x86_64-pc-windows-msvc /imsvc${xwin}/crt/include /imsvc${xwin}/sdk/include/ucrt /imsvc${xwin}/sdk/include/um /imsvc${xwin}/sdk/include/shared /imsvc${xwin}/sdk/include/winrt")
set(CMAKE_C_FLAGS_INIT "${xwin_flags}")
set(CMAKE_CXX_FLAGS_INIT "${xwin_flags}")
set(xwin_libs "/libpath:${xwin}/crt/lib/x86_64 /libpath:${xwin}/sdk/lib/um/x86_64 /libpath:${xwin}/sdk/lib/ucrt/x86_64")
set(CMAKE_EXE_LINKER_FLAGS_INIT "${xwin_libs}")

set(CMAKE_FIND_ROOT_PATH_MODE_PROGRAM NEVER)
set(CMAKE_FIND_ROOT_PATH_MODE_LIBRARY ONLY)
set(CMAKE_FIND_ROOT_PATH_MODE_INCLUDE ONLY)
