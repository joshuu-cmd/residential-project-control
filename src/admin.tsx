


type Props = {
  value: string;
  onValueChange: (value: string) => void;
};

function Admin( {value, onValueChange}: Props){
    return(
        <div className="admin">
            <h1>Admin Panel</h1>
            <input value={value} onChange={(event) => onValueChange(event.target.value)}/>
        </div>
    )
}
export default Admin