import { useEffect, useRef, useState } from "react";
import { FaChevronDown, FaSpinner } from "react-icons/fa6";

const TokenDropdown = ({ tokens, isTokensLoading, onSelect }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [selected, setSelected] = useState(null);
  const dropdownRef = useRef(null);

  // Close when clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleItemSelect = (token) => {
    setSelected(token);
    setIsOpen(false);
    onSelect(token._id); // return _id value
  };

  return (
    <div className="relative w-full sm:w-72" ref={dropdownRef}>
      {/* Trigger */}
      <div
        onClick={() => (!isTokensLoading ? setIsOpen(!isOpen) : null)}
        className="w-full px-4 py-4 border-2 border-gray-200 rounded-2xl shadow-sm transition-all flex items-center justify-between cursor-pointer glassmorphism token-dropdown-trigger"
        style={{
          background:
            "linear-gradient(135deg, rgba(34,193,195,0.25) 0%, rgba(253,187,45,0.18) 100%)",
          backdropFilter: "blur(12px)",
          WebkitBackdropFilter: "blur(12px)",
          border: "1px solid rgba(255,255,255,0.18)",
        }}
      >
        <div className="flex items-center gap-2">
          {selected?.tokenLogo && selected.tokenLogo !== "" && (
            <img
              src={selected.tokenLogo}
              alt={selected.tokenSymbol}
              className="w-6 h-6 rounded-md object-contain bg-gray-100 p-0.5"
              onError={(e) => {
                e.target.src = "https://via.placeholder.com/24";
              }}
            />
          )}
          <span className="text-gray-700 font-medium truncate">
            {isTokensLoading
              ? "Loading..."
              : selected
              ? `${selected.tokenNumber} - ${selected.tokenSymbol}`
              : "All Tokens"}
          </span>
        </div>

        {isTokensLoading && (
          <FaSpinner className="animate-spin text-blue-500 ml-2" />
        )}
        {!isTokensLoading && (
          <FaChevronDown
            className={`text-gray-500 transition ${isOpen ? "rotate-180" : ""}`}
          />
        )}
      </div>

      {/* List */}
      {isOpen && !isTokensLoading && (
        <div
          className="absolute mt-2 w-full border border-gray-100 rounded-2xl shadow-xl max-h-64 overflow-y-auto z-50 animate-scaleIn origin-top glassmorphism token-dropdown-list"
          style={{
            background:
              "linear-gradient(135deg, rgba(34,193,195,0.35) 0%, rgba(253,187,45,0.18) 100%)",
            backdropFilter: "blur(16px)",
            WebkitBackdropFilter: "blur(16px)",
            border: "1px solid rgba(255,255,255,0.18)",
          }}
        >
          {/* All Tokens option */}
          <div
            onClick={() => {
              setSelected(null);
              setIsOpen(false);
              onSelect("");
            }}
            className="flex items-center gap-2 px-4 py-3 cursor-pointer transition-all border-b border-gray-50 last:border-none token-dropdown-item"
          >
            <span className="text-gray-800 text-sm font-medium">
              All Tokens
            </span>
          </div>
          {tokens.length > 0 &&
            tokens.map((token) => (
              <div
                key={token._id}
                onClick={() => handleItemSelect(token)}
                className="flex items-center gap-2 px-4 py-3 cursor-pointer transition-all border-b border-gray-50 last:border-none token-dropdown-item"
              >
                {token.tokenLogo && token.tokenLogo !== "" && (
                  <img
                    src={token.tokenLogo}
                    alt={token.tokenSymbol}
                    className="w-6 h-6 rounded-md object-contain bg-gray-100 p-0.5"
                    onError={(e) => {
                      e.target.src = "https://via.placeholder.com/24";
                    }}
                  />
                )}
                <span className="text-gray-800 text-sm font-medium">
                  {token.tokenNumber} - {token.tokenSymbol}
                </span>
              </div>
            ))}
          {/* Gradient and hover styles for dropdown */}
          <style>{`
                .token-dropdown-trigger {
                  transition: box-shadow 0.2s, border 0.2s, background 0.2s;
                }
                .token-dropdown-trigger:hover {
                  box-shadow: 0 8px 32px 0 rgba(31, 38, 135, 0.18);
                  border: 2px solid #0ea5e9;
                  background: linear-gradient(135deg, #0ea5e9 0%, #fbbf24 100%);
                  color: #fff;
                }
                .token-dropdown-list {
                  transition: background 0.2s;
                }
                .token-dropdown-item {
                  transition: background 0.18s, color 0.18s;
                }
                .token-dropdown-item:hover {
                  background: linear-gradient(90deg, #0ea5e9 0%, #fbbf24 100%);
                  color: #fff;
                }
              `}</style>
        </div>
      )}

      {/* Empty */}
      {!isTokensLoading && tokens.length === 0 && isOpen && (
        <div className="absolute mt-2 w-full bg-white text-center rounded-2xl p-4 shadow-lg text-gray-500 text-sm">
          No Tokens Found
        </div>
      )}

      {/* Animation CSS */}
      <style>{`
        @keyframes scaleIn {
          from { transform: scale(0.95); opacity: 0; }
          to { transform: scale(1); opacity: 1; }
        }
        .animate-scaleIn {
          animation: scaleIn 0.2s ease-out;
        }
      `}</style>
    </div>
  );
};

export default TokenDropdown;
