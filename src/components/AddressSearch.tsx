import { useEffect, useRef } from "react";
import { Check, MapPin } from "lucide-react";
import { Input } from "@/components/ui/input";

interface Location {
  lat: number;
  lng: number;
}

interface AddressSearchProps {
  value: string;
  onChange: (address: string) => void;
  onLocationSelect: (location: Location | null) => void;
  hasLocation?: boolean;
}

const AddressSearch = ({
  value,
  onChange,
  onLocationSelect,
  hasLocation = false,
}: AddressSearchProps) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const autocompleteRef = useRef<google.maps.places.Autocomplete | null>(null);
  const onChangeRef = useRef(onChange);
  const onLocationSelectRef = useRef(onLocationSelect);

  onChangeRef.current = onChange;
  onLocationSelectRef.current = onLocationSelect;

  useEffect(() => {
    if (!inputRef.current || !window.google?.maps?.places) return;

    try {
      autocompleteRef.current = new window.google.maps.places.Autocomplete(
        inputRef.current,
        {
          componentRestrictions: { country: "br" },
          fields: ["formatted_address", "geometry"],
        }
      );

      const listener = autocompleteRef.current.addListener("place_changed", () => {
        const place = autocompleteRef.current?.getPlace();

        if (place?.geometry?.location) {
          onChangeRef.current(place.formatted_address || "");
          onLocationSelectRef.current({
            lat: place.geometry.location.lat(),
            lng: place.geometry.location.lng(),
          });
        }
      });

      return () => {
        if (window.google?.maps?.event) {
          window.google.maps.event.removeListener(listener);
        }
      };
    } catch (error) {
      console.error("Error initializing Google Maps Autocomplete:", error);
    }
  }, []);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onChange(e.target.value);
    if (hasLocation) {
      onLocationSelect(null);
    }
  };

  return (
    <div className="relative">
      <Input
        ref={inputRef}
        type="text"
        value={value}
        onChange={handleInputChange}
        placeholder="Digite o endereço e selecione na lista..."
        className={`h-9 rounded-[4px] bg-white pr-9 text-[#323338] placeholder:text-[#676879]/70 focus-visible:ring-0 focus-visible:ring-offset-0 focus-visible:border-[#0073EA] ${
          hasLocation
            ? "border-[#00C875]"
            : value.trim().length > 0
            ? "border-[#FDAB3D]"
            : "border-[#C3C6D4]"
        }`}
      />
      <div className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
        {hasLocation ? (
          <Check className="h-4 w-4 text-[#00C875]" />
        ) : (
          <MapPin
            className={`h-4 w-4 ${
              value.trim().length > 0 ? "text-[#FDAB3D]" : "text-[#676879]"
            }`}
          />
        )}
      </div>
    </div>
  );
};

export default AddressSearch;
